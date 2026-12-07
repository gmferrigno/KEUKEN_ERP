'use client';

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Form, { GroupItem, SimpleItem, Label } from 'devextreme-react/form';
import { Switch } from 'devextreme-react/switch';
import { Button, GenericSelectBox } from '@repo/devextreme';
import { custom } from 'devextreme/ui/dialog';
import notify from 'devextreme/ui/notify';
import {
    IFCatalogVersionMeta,
    IFLicenseContract,
    IFLicensePutRequest,
    IFLicenseValidityPatch,
    IFModuleOverride,
    IFQuotaOverride,
    TFLicensePlanCode,
    TFProductModuleCode,
    TFQuotaCode,
} from '@repo/api-contracts/erp';
import {
    IFCompanyLicenseRow,
    licenseCompanyService,
} from '@repo/erp-services/userContext/licenseCompany.service';
import { mdmService } from '@repo/erp-services/mdm.service';
import { mapMdmError } from '@repo/erp-api-client';
import { canDo, LICENSE_PLANS } from '@repo/access';
import PERMISSIONS_CONSTANTS from '@repo/access';
import { useAuth } from '@/contexts/AuthContext';
import SectionHeader from '../../components/section/sectionHeader';
import {
    SysAdminEmptyState,
    SysAdminLoadingState,
    SysAdminMetaField,
    SysAdminMetaGrid,
    SysAdminPanel,
    SysAdminPanelBody,
    SysAdminPanelFooter,
    SysAdminPanelHeader,
    SysAdminToolbar,
} from '../components/sysAdminChrome';
import { useCompaniesList } from '../components/useCompaniesList';
import { useCompanyQueryParam } from '../components/useCompanyQueryParam';
import LicenseBadges from './components/licenseBadges';
import {
    LICENSE_STATUS_LABELS,
    LICENSE_WARNING_LABELS,
    PRODUCT_MODULES,
    QUOTA_CODES,
} from '../lib/constants';

type LicenseFormState = {
    plan: TFLicensePlanCode | string;

    catalogVersionId: string | null;
    validFrom: string | null;
    validUntil: string | null;
    graceDays: number;
    moduleOverrides: Record<string, boolean | null>;
    quotaOverrides: Record<string, number | '' | null>;
};

const emptyForm = (): LicenseFormState => ({
    plan: 'core',
    catalogVersionId: null,
    validFrom: null,
    validUntil: null,
    graceDays: 7,
    moduleOverrides: Object.fromEntries(PRODUCT_MODULES.map((m) => [m.id, null])),
    quotaOverrides: Object.fromEntries(QUOTA_CODES.map((q) => [q.id, ''])),
});

function contractToForm(license: IFLicenseContract | null): LicenseFormState {
    if (!license) return emptyForm();

    const moduleOverrides = Object.fromEntries(
        PRODUCT_MODULES.map((m) => {
            const found = license.moduleOverrides.find((o) => o.moduleCode === m.id);
            return [m.id, found ? found.enabled : null] as const;
        })
    ) as LicenseFormState['moduleOverrides'];

    const quotaOverrides = Object.fromEntries(
        QUOTA_CODES.map((q) => {
            const found = license.quotaOverrides.find((o) => o.quotaCode === q.id);
            return [q.id, found ? (found.maxCount ?? null) : ''] as const;
        })
    ) as LicenseFormState['quotaOverrides'];

    return {
        plan: license.plan,
        catalogVersionId: license.catalogVersionId || null,
        validFrom: license.validFrom,
        validUntil: license.validUntil,
        graceDays: license.graceDays ?? 7,
        moduleOverrides,
        quotaOverrides,
    };
}

function formToPutRequest(form: LicenseFormState): IFLicensePutRequest {
    const moduleOverrides: IFModuleOverride[] = Object.entries(form.moduleOverrides)
        .filter(([, enabled]) => enabled !== null && enabled !== undefined)
        .map(([moduleCode, enabled]) => ({
            moduleCode: moduleCode as TFProductModuleCode,
            enabled: Boolean(enabled),
        }));

    const quotaOverrides: IFQuotaOverride[] = Object.entries(form.quotaOverrides)
        .filter(([, maxCount]) => maxCount !== '')
        .map(([quotaCode, maxCount]) => ({
            quotaCode: quotaCode as TFQuotaCode,
            maxCount: maxCount === null || maxCount === undefined ? null : Number(maxCount),
        }));

    return {
        plan: form.plan,
        validFrom: form.validFrom || null,
        validUntil: form.validUntil || null,
        graceDays: Number(form.graceDays) >= 0 ? Number(form.graceDays) : 7,
        catalogVersionId: form.catalogVersionId || undefined,
        moduleOverrides: moduleOverrides.length ? moduleOverrides : undefined,
        quotaOverrides: quotaOverrides.length ? quotaOverrides : undefined,
    };
}

function planLabel(plan: string | null | undefined): string {
    if (!plan) return '—';
    return LICENSE_PLANS.find((p) => p.id === plan)?.name || plan;
}

function formatValidityRange(from: string | null, until: string | null): string {
    const start = from || 'Vigente';
    const end = until || 'Sin vencimiento';
    return `${start} → ${end}`;
}

function LicensesClientInner() {
    const { token, permissions, isSuperAdmin } = useAuth();
    const { companies, loading: loadingCompanies } = useCompaniesList();
    const { companyId, setCompanyId } = useCompanyQueryParam();

    const formRef = useRef<any>(null);
    const validityFormRef = useRef<any>(null);

    const [license, setLicense] = useState<IFLicenseContract | null>(null);
    const [loadingLicense, setLoadingLicense] = useState(false);
    const [saving, setSaving] = useState(false);
    const [formData, setFormData] = useState<LicenseFormState>(emptyForm);
    const [validityData, setValidityData] = useState<IFLicenseValidityPatch>({
        validFrom: null,
        validUntil: null,
        graceDays: 7,
    });
    const [showAssignForm, setShowAssignForm] = useState(false);
    const [catalogVersions, setCatalogVersions] = useState<IFCatalogVersionMeta[]>([]);
    const [loadingCatalogVersions, setLoadingCatalogVersions] = useState(false);
    const [licenseRows, setLicenseRows] = useState<IFCompanyLicenseRow[]>([]);
    const [loadingLicenseRows, setLoadingLicenseRows] = useState(false);
    const [companyIsMdm, setCompanyIsMdm] = useState(false);
    const [togglingMdm, setTogglingMdm] = useState(false);
    const isTogglingMdmRef = useRef(false);

    const canModify = useMemo(() => {
        return Boolean(isSuperAdmin || (permissions && canDo('modify', PERMISSIONS_CONSTANTS.modifySysAdmin, permissions)));
    }, [isSuperAdmin, permissions]);

    const selectedCompany = useMemo(
        () => companies.find((c) => c.id === companyId) ?? null,
        [companies, companyId]
    );

    useEffect(() => {
        if (!companyId) {
            setCompanyIsMdm(false);
            return;
        }
        setCompanyIsMdm(Boolean(companies.find((c) => c.id === companyId)?.isMdm));
    }, [companyId, companies]);


    const publishedCatalogVersions = useMemo(
        () => catalogVersions.filter((v) => v.status === 'published'),
        [catalogVersions]
    );

    const applyLicenseToState = useCallback((data: IFLicenseContract | null) => {
        setLicense(data);
        setFormData(contractToForm(data));
        setShowAssignForm(!data || data.status === 'revoked');
        if (data) {
            setValidityData({
                validFrom: data.validFrom,
                validUntil: data.validUntil,
                graceDays: data.graceDays,
            });
        }
    }, []);

    const upsertLicenseRow = useCallback((companyId: string, companyName: string, next: IFLicenseContract | null) => {
        setLicenseRows((prev) => {
            const idx = prev.findIndex((r) => r.companyId === companyId);
            const row: IFCompanyLicenseRow = { companyId, companyName, license: next };
            if (idx === -1) return [...prev, row];
            const copy = [...prev];
            copy[idx] = row;
            return copy;
        });
    }, []);

    const loadLicense = useCallback(async (id: string) => {
        if (!token) return;
        setLoadingLicense(true);
        try {
            const data = await licenseCompanyService.getCompanyLicense(id, token);
            applyLicenseToState(data);
            const companyName = companies.find((c) => c.id === id)?.name || id;
            upsertLicenseRow(id, companyName, data);
        } catch (err: any) {
            console.error(err);
            notify(err?.message || 'Error al obtener la licencia', 'error', 3500);
            applyLicenseToState(null);
            setShowAssignForm(true);
        } finally {
            setLoadingLicense(false);
        }
    }, [token, companies, applyLicenseToState, upsertLicenseRow]);

    const loadLicenseRows = useCallback(async () => {
        if (!token || companies.length === 0) return;
        setLoadingLicenseRows(true);
        try {
            const rows = await licenseCompanyService.listCompanyLicenses(
                companies.map((c) => ({ id: c.id, name: c.name })),
                token
            );
            setLicenseRows(rows);
        } catch (err: any) {
            console.error(err);
            notify(err?.message || 'No se pudo listar las licencias', 'error', 3500);
            setLicenseRows([]);
        } finally {
            setLoadingLicenseRows(false);
        }
    }, [token, companies]);

    const loadCatalogVersions = useCallback(async () => {
        if (!token || !isSuperAdmin) return;
        setLoadingCatalogVersions(true);
        try {
            const versions = await licenseCompanyService.listCatalogVersions(token);
            setCatalogVersions(versions);
        } catch (err: any) {
            console.error(err);
            notify(err?.message || 'No se pudieron cargar las versiones de catálogo', 'error', 3500);
            setCatalogVersions([]);
        } finally {
            setLoadingCatalogVersions(false);
        }
    }, [token, isSuperAdmin]);

    useEffect(() => {
        if (!loadingCompanies && companies.length > 0) {
            void loadLicenseRows();
        }
    }, [loadingCompanies, companies, loadLicenseRows]);

    useEffect(() => {
        if (companyId) {
            void loadLicense(companyId);
        } else {
            setLicense(null);
            setFormData(emptyForm());
            setShowAssignForm(false);
        }
    }, [companyId, loadLicense]);

    useEffect(() => {
        if (showAssignForm) {
            void loadCatalogVersions();
        }
    }, [showAssignForm, loadCatalogVersions]);

    const handleSavePut = async () => {
        if (!token || !companyId || !canModify) return;
        const formInstance = formRef.current?.instance();
        const validation = formInstance?.validate();
        if (validation && !validation.isValid) return;

        const current = (formInstance?.option('formData') as LicenseFormState) || formData;
        if (current.moduleOverrides?.core === false) {
            notify('No se puede deshabilitar el módulo core', 'error', 3000);
            return;
        }

        setSaving(true);
        try {
            const body = formToPutRequest(current);
            const updated = await licenseCompanyService.putCompanyLicense(companyId, body, token);
            applyLicenseToState(updated);
            setShowAssignForm(false);
            const companyName = companies.find((c) => c.id === companyId)?.name || companyId;
            upsertLicenseRow(companyId, companyName, updated);
            notify('Licencia asignada / reemplazada', 'success', 2500);
        } catch (err: any) {
            console.error(err);
            notify(err?.message || 'No se pudo guardar la licencia', 'error', 4000);
        } finally {
            setSaving(false);
        }
    };

    const handlePatchValidity = async () => {
        if (!token || !companyId || !canModify) return;
        const formInstance = validityFormRef.current?.instance();
        const current = (formInstance?.option('formData') as IFLicenseValidityPatch) || validityData;

        setSaving(true);
        try {
            const updated = await licenseCompanyService.patchLicenseValidity(companyId, {
                validFrom: current.validFrom ?? null,
                validUntil: current.validUntil ?? null,
                graceDays: current.graceDays,
            }, token);
            applyLicenseToState(updated);
            const companyName = companies.find((c) => c.id === companyId)?.name || companyId;
            upsertLicenseRow(companyId, companyName, updated);
            notify('Vigencia actualizada', 'success', 2500);
        } catch (err: any) {
            console.error(err);
            notify(err?.message || 'No se pudo actualizar la vigencia', 'error', 4000);
        } finally {
            setSaving(false);
        }
    };

    const handleRevoke = async () => {
        if (!token || !companyId || !canModify) return;

        const result = await custom({
            title: 'Revocar licencia',
            messageHtml: '¿Revocar la licencia activa/en gracia de esta compañía? El acceso quedará candado hasta un nuevo PUT.',
            buttons: [
                { text: 'Cancelar', onClick: () => false },
                { text: 'Revocar', onClick: () => true },
            ],
        }).show();

        if (!result) return;

        setSaving(true);
        try {
            const updated = await licenseCompanyService.revokeCompanyLicense(companyId, token);
            applyLicenseToState(updated);
            const companyName = companies.find((c) => c.id === companyId)?.name || companyId;
            upsertLicenseRow(companyId, companyName, updated);
            notify('Licencia revocada', 'success', 2500);
        } catch (err: any) {
            console.error(err);
            notify(err?.message || 'No se pudo revocar la licencia', 'error', 4000);
        } finally {
            setSaving(false);
        }
    };

    const canRevoke = Boolean(
        canModify &&
        license &&
        (license.status === 'active' || (license.status === 'expired' && license.warning === 'in_grace'))
    );

    const canPatchValidity = Boolean(
        canModify &&
        license &&
        license.status !== 'revoked'
    );

    const showPutForm = Boolean(companyId && showAssignForm);
    const showMdmSwitch = Boolean(
        canModify &&
        companyId &&
        license &&
        license.plan === 'mdm' &&
        license.status !== 'revoked'
    );

    const handleToggleCompanyMdm = useCallback(
        async (next: boolean) => {
            if (!companyId || !token) return;
            if (next === companyIsMdm) return;
            if (isTogglingMdmRef.current) return;

            isTogglingMdmRef.current = true;
            setTogglingMdm(true);
            setCompanyIsMdm(next);

            try {
                const result = await mdmService.setCompanyMdm(companyId, next, token);
                setCompanyIsMdm(Boolean(result.isMdm));
                notify(
                    result.isMdm
                        ? 'Modo Catálogo Maestro activado para la empresa'
                        : 'Modo Catálogo Maestro desactivado para la empresa',
                    'success',
                    3000
                );
            } catch (error: unknown) {
                console.error('Error al cambiar modo Catálogo:', error);
                notify(mapMdmError(error), 'error', 4000);
                setCompanyIsMdm(Boolean(selectedCompany?.isMdm));
            } finally {
                isTogglingMdmRef.current = false;
                setTogglingMdm(false);
            }
        },
        [companyId, token, companyIsMdm, selectedCompany?.isMdm]
    );

    const companyTitle = selectedCompany?.name || 'Compañía';

    return (
        <div className="flex flex-col w-full h-full gap-y-3 overflow-hidden">
            <SectionHeader title="SysAdmin · Licencias" />

            <SysAdminToolbar>
                <div className="flex flex-col gap-1.5 w-full">
                    <label className="text-[11px] uppercase tracking-wide text-main/50">Compañía</label>
                    <GenericSelectBox
                        dataSource={companies}
                        value={companyId ?? undefined}
                        displayExpr="name"
                        valueExpr="id"
                        searchExpr={['name', 'taxId']}
                        placeholder={loadingCompanies ? 'Cargando compañías…' : 'Seleccionar compañía'}
                        disabled={loadingCompanies}
                        deferRendering={false}
                        width="100%"
                        onValueChanged={(e) => {
                            if (!e.event) return;
                            const next = e.value == null || e.value === '' ? null : String(e.value);
                            if (next === (companyId ?? null)) return;
                            setCompanyId(next);
                        }}
                    />
                    {companyId && !loadingLicense ? (
                        <div className="flex flex-wrap justify-between items-center gap-x-3 gap-y-1.5">
                            <LicenseBadges license={license} />
                            {showMdmSwitch ? (
                                <div
                                    className={`inline-flex items-center gap-2 ${togglingMdm ? 'opacity-60' : ''}`}
                                    title={
                                        companyIsMdm
                                            ? 'Desactivar Catálogo Maestro'
                                            : 'Activar Catálogo Maestro'
                                    }
                                >
                                    {togglingMdm ? (
                                        <i className="dx-icon dx-icon-refresh animate-spin text-focus-500 text-sm" />
                                    ) : null}
                                    <span className="text-xs text-main/70 select-none whitespace-nowrap">
                                        Catálogo Maestro
                                    </span>
                                    <Switch
                                        value={companyIsMdm}
                                        switchedOnText=""
                                        switchedOffText=""
                                        onValueChanged={(e) => {
                                            if (!e.event) return;
                                            if (e.value === companyIsMdm) return;
                                            if (isTogglingMdmRef.current) return;
                                            void handleToggleCompanyMdm(Boolean(e.value));
                                        }}
                                        readOnly={togglingMdm || saving}
                                        disabled={togglingMdm || saving}
                                    />
                                </div>
                            ) : null}
                        </div>
                    ) : null}
                </div>
            </SysAdminToolbar>

            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain w-full">
                <div className="flex flex-col gap-3 w-full">
                    {!companyId ? (
                        <SysAdminPanel className="w-full min-h-[280px] shrink-0">
                            <SysAdminPanelHeader
                                title="Licencias por compañía"
                                description="Seleccioná una fila para ver el detalle o usá el selector de arriba."
                            />
                            <SysAdminPanelBody>
                                {loadingCompanies || loadingLicenseRows ? (
                                    <SysAdminLoadingState label="Cargando licencias…" />
                                ) : licenseRows.length === 0 ? (
                                    <SysAdminEmptyState
                                        icon="key"
                                        title="Sin compañías"
                                        description="No hay compañías disponibles para consultar licencias."
                                    />
                                ) : (
                                    <div className="overflow-x-auto rounded-dx border border-main/10">
                                        <table className="w-full text-sm text-left">
                                            <thead className="bg-primary-500/40 text-[11px] uppercase tracking-wide text-main/50">
                                                <tr>
                                                    <th className="px-3 py-2 font-medium">Compañía</th>
                                                    <th className="px-3 py-2 font-medium">Plan</th>
                                                    <th className="px-3 py-2 font-medium">Estado</th>
                                                    <th className="px-3 py-2 font-medium">Alerta</th>
                                                    <th className="px-3 py-2 font-medium">Catálogo</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {licenseRows.map((row) => {
                                                    const lic = row.license;
                                                    return (
                                                        <tr
                                                            key={row.companyId}
                                                            className="border-t border-main/10 hover:bg-primary-500/20 cursor-pointer transition-colors"
                                                            onClick={() => setCompanyId(row.companyId)}
                                                        >
                                                            <td className="px-3 py-2 text-main font-medium">
                                                                {row.companyName}
                                                            </td>
                                                            <td className="px-3 py-2 text-main/80">
                                                                {planLabel(lic?.plan)}
                                                            </td>
                                                            <td className="px-3 py-2 text-main/80">
                                                                {lic
                                                                    ? LICENSE_STATUS_LABELS[lic.status] ||
                                                                      lic.status
                                                                    : 'Sin licencia'}
                                                            </td>
                                                            <td className="px-3 py-2 text-main/80">
                                                                {lic?.warning
                                                                    ? LICENSE_WARNING_LABELS[lic.warning] ||
                                                                      lic.warning
                                                                    : '—'}
                                                            </td>
                                                            <td className="px-3 py-2 text-main/80 font-mono text-xs">
                                                                {lic?.catalogVersion ?? '—'}
                                                            </td>
                                                        </tr>
                                                    );
                                                })}
                                            </tbody>
                                        </table>
                                    </div>
                                )}
                            </SysAdminPanelBody>
                        </SysAdminPanel>
                    ) : loadingLicense ? (
                        <SysAdminPanel className="w-full min-h-[200px] shrink-0">
                            <SysAdminLoadingState label="Cargando licencia…" />
                        </SysAdminPanel>
                    ) : (
                        <>
                            {license ? (
                                <SysAdminPanel className="w-full shrink-0">
                                    <SysAdminPanelHeader
                                        title={`Licencia · ${companyTitle}`}
                                        description={`Plan ${planLabel(license.plan)} · catálogo ${license.catalogVersion || '—'}`}
                                    />
                                    <SysAdminPanelBody>
                                        <SysAdminMetaGrid>
                                            <SysAdminMetaField label="Plan">
                                                {planLabel(license.plan)}
                                            </SysAdminMetaField>
                                            <SysAdminMetaField label="Estado">
                                                {LICENSE_STATUS_LABELS[license.status] || license.status}
                                            </SysAdminMetaField>
                                            <SysAdminMetaField label="Vigencia" className="md:col-span-2">
                                                {formatValidityRange(license.validFrom, license.validUntil)}
                                                <span className="text-main/50">
                                                    {' '}
                                                    · {license.graceDays} días de gracia
                                                </span>
                                            </SysAdminMetaField>
                                            <SysAdminMetaField label="Módulos">
                                                {license.lockout || license.modulesEffective.length === 0
                                                    ? '—'
                                                    : license.modulesEffective.join(', ')}
                                            </SysAdminMetaField>
                                            <SysAdminMetaField label="Cuotas">
                                                {Object.keys(license.quotasEffective || {}).length === 0
                                                    ? '—'
                                                    : Object.entries(license.quotasEffective)
                                                          .map(([k, v]) => `${k}: ${v === null ? '∞' : v}`)
                                                          .join(' · ')}
                                            </SysAdminMetaField>
                                        </SysAdminMetaGrid>
                                    </SysAdminPanelBody>
                                    <SysAdminPanelFooter>
                                        {license.status !== 'revoked' ? (
                                            <Button
                                                text="Reemplazar licencia"
                                                stylingMode="outlined"
                                                disabled={!canModify || saving}
                                                onClick={() => setShowAssignForm(true)}
                                            />
                                        ) : null}
                                        <Button
                                            text="Revocar"
                                            type="danger"
                                            stylingMode="outlined"
                                            disabled={!canRevoke || saving}
                                            onClick={() => void handleRevoke()}
                                        />
                                    </SysAdminPanelFooter>
                                </SysAdminPanel>
                            ) : null}

                            {canPatchValidity && !showPutForm ? (
                                <SysAdminPanel className="w-full shrink-0">
                                    <SysAdminPanelHeader
                                        title="Vigencia"
                                        description="Ajustá fechas y días de gracia sin reemplazar el plan."
                                    />
                                    <SysAdminPanelBody>
                                        <Form
                                            ref={validityFormRef}
                                            formData={validityData}
                                            onFieldDataChanged={(e) => {
                                                if (!e.dataField) return;
                                                setValidityData((prev) => ({
                                                    ...prev,
                                                    [e.dataField as string]: e.value,
                                                }));
                                            }}
                                            labelLocation="top"
                                            colCount={3}
                                        >
                                            <SimpleItem
                                                dataField="validFrom"
                                                editorType="dxDateBox"
                                                editorOptions={{
                                                    type: 'date',
                                                    displayFormat: 'yyyy-MM-dd',
                                                    dateSerializationFormat: 'yyyy-MM-dd',
                                                    openOnFieldClick: true,
                                                }}
                                            >
                                                <Label text="Desde" />
                                            </SimpleItem>
                                            <SimpleItem
                                                dataField="validUntil"
                                                editorType="dxDateBox"
                                                editorOptions={{
                                                    type: 'date',
                                                    displayFormat: 'yyyy-MM-dd',
                                                    dateSerializationFormat: 'yyyy-MM-dd',
                                                    openOnFieldClick: true,
                                                    showClearButton: true,
                                                }}
                                            >
                                                <Label text="Hasta" />
                                            </SimpleItem>
                                            <SimpleItem
                                                dataField="graceDays"
                                                editorType="dxNumberBox"
                                                editorOptions={{ min: 0, showSpinButtons: true }}
                                            >
                                                <Label text="Días de gracia" />
                                            </SimpleItem>
                                        </Form>
                                    </SysAdminPanelBody>
                                    <SysAdminPanelFooter>
                                        <Button
                                            text="Guardar vigencia"
                                            type="default"
                                            disabled={!canModify || saving}
                                            onClick={() => void handlePatchValidity()}
                                        />
                                    </SysAdminPanelFooter>
                                </SysAdminPanel>
                            ) : null}

                            {!license && !showAssignForm ? (
                                <SysAdminPanel className="w-full min-h-[280px] shrink-0">
                                    <SysAdminEmptyState
                                        icon="lock"
                                        title="Sin licencia"
                                        description={`${companyTitle} no tiene licencia asignada. Sin ella, el acceso queda bloqueado.`}
                                        action={
                                            canModify ? (
                                                <Button
                                                    text="Asignar licencia"
                                                    type="default"
                                                    onClick={() => {
                                                        setFormData(emptyForm());
                                                        setShowAssignForm(true);
                                                    }}
                                                />
                                            ) : null
                                        }
                                    />
                                </SysAdminPanel>
                            ) : null}

                            {showPutForm ? (
                                <SysAdminPanel className="w-full shrink-0">
                                    <SysAdminPanelHeader
                                        title={license ? 'Reemplazar licencia' : 'Asignar licencia'}
                                        description={`Definí plan, vigencia y overrides para ${companyTitle}.`}
                                    />
                                    <SysAdminPanelBody>
                                        <Form
                                            ref={formRef}
                                            formData={formData}
                                            onFieldDataChanged={(e) => {
                                                if (!e.dataField) return;
                                                setFormData((prev) => {
                                                    const next = { ...prev } as any;
                                                    const path = String(e.dataField).split('.');
                                                    if (path.length === 1) {
                                                        next[path[0]] = e.value;
                                                    } else if (path.length === 2) {
                                                        next[path[0]] = {
                                                            ...next[path[0]],
                                                            [path[1]]: e.value,
                                                        };
                                                    }
                                                    return next;
                                                });
                                            }}
                                            labelLocation="top"
                                            colCount={2}
                                            disabled={!canModify}
                                        >
                                            <GroupItem colCount={2} colSpan={2} caption="Plan y vigencia">
                                                <SimpleItem
                                                    dataField="plan"
                                                    editorType="dxSelectBox"
                                                    isRequired
                                                    editorOptions={{
                                                        dataSource: LICENSE_PLANS,
                                                        displayExpr: 'name',
                                                        valueExpr: 'id',
                                                        searchEnabled: true,
                                                    }}
                                                >
                                                    <Label text="Plan" />
                                                </SimpleItem>
                                                <SimpleItem
                                                    dataField="catalogVersionId"
                                                    editorType="dxSelectBox"
                                                    editorOptions={{
                                                        dataSource: publishedCatalogVersions,
                                                        displayExpr: 'code',
                                                        valueExpr: 'id',
                                                        searchEnabled: true,
                                                        showClearButton: true,
                                                        disabled: loadingCatalogVersions,
                                                        placeholder: loadingCatalogVersions
                                                            ? 'Cargando…'
                                                            : 'Última publicada',
                                                        noDataText: isSuperAdmin
                                                            ? 'No hay versiones publicadas'
                                                            : 'Solo superadmin puede listar el catálogo',
                                                    }}
                                                >
                                                    <Label text="Versión de catálogo" />
                                                </SimpleItem>
                                                <SimpleItem
                                                    dataField="graceDays"
                                                    editorType="dxNumberBox"
                                                    editorOptions={{ min: 0, showSpinButtons: true }}
                                                >
                                                    <Label text="Días de gracia" />
                                                </SimpleItem>
                                                <SimpleItem
                                                    dataField="validFrom"
                                                    editorType="dxDateBox"
                                                    editorOptions={{
                                                        type: 'date',
                                                        displayFormat: 'yyyy-MM-dd',
                                                        dateSerializationFormat: 'yyyy-MM-dd',
                                                        openOnFieldClick: true,
                                                        showClearButton: true,
                                                    }}
                                                >
                                                    <Label text="Desde" />
                                                </SimpleItem>
                                                <SimpleItem
                                                    dataField="validUntil"
                                                    editorType="dxDateBox"
                                                    editorOptions={{
                                                        type: 'date',
                                                        displayFormat: 'yyyy-MM-dd',
                                                        dateSerializationFormat: 'yyyy-MM-dd',
                                                        openOnFieldClick: true,
                                                        showClearButton: true,
                                                    }}
                                                    colSpan={2}
                                                >
                                                    <Label text="Hasta" />
                                                </SimpleItem>
                                            </GroupItem>

                                            <GroupItem colCount={2} colSpan={2} caption="Módulos">
                                                {PRODUCT_MODULES.map((mod) => (
                                                    <SimpleItem
                                                        key={mod.id}
                                                        dataField={`moduleOverrides.${mod.id}`}
                                                        editorType="dxSelectBox"
                                                        editorOptions={{
                                                            dataSource: [
                                                                { id: null, name: 'Heredar del plan' },
                                                                { id: true, name: 'Forzar activo' },
                                                                { id: false, name: 'Forzar inactivo' },
                                                            ],
                                                            displayExpr: 'name',
                                                            valueExpr: 'id',
                                                        }}
                                                    >
                                                        <Label text={mod.name} />
                                                    </SimpleItem>
                                                ))}
                                            </GroupItem>

                                            <GroupItem colCount={3} colSpan={2} caption="Cuotas">
                                                {QUOTA_CODES.map((q) => (
                                                    <SimpleItem
                                                        key={q.id}
                                                        dataField={`quotaOverrides.${q.id}`}
                                                        editorType="dxNumberBox"
                                                        editorOptions={{
                                                            min: 0,
                                                            showSpinButtons: true,
                                                            showClearButton: true,
                                                            placeholder: 'Heredar',
                                                        }}
                                                    >
                                                        <Label text={q.name} />
                                                    </SimpleItem>
                                                ))}
                                            </GroupItem>
                                        </Form>
                                    </SysAdminPanelBody>
                                    <SysAdminPanelFooter>
                                        {license && license.status !== 'revoked' ? (
                                            <Button
                                                text="Cancelar"
                                                stylingMode="text"
                                                disabled={saving}
                                                onClick={() => {
                                                    setFormData(contractToForm(license));
                                                    setShowAssignForm(false);
                                                }}
                                            />
                                        ) : null}
                                        <Button
                                            text={license ? 'Reemplazar licencia' : 'Asignar licencia'}
                                            type="default"
                                            disabled={!canModify || saving}
                                            onClick={() => void handleSavePut()}
                                        />
                                    </SysAdminPanelFooter>
                                </SysAdminPanel>
                            ) : null}
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}

export default function LicensesClient() {
    return (
        <Suspense fallback={<SysAdminLoadingState label="Cargando…" />}>
            <LicensesClientInner />
        </Suspense>
    );
}
