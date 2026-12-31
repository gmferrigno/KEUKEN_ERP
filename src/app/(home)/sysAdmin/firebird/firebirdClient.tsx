'use client';

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Form, { SimpleItem, Label } from 'devextreme-react/form';
import {
    GenericCardSkeleton,
    GenericEmpty,
    GenericSectionCard,
    GenericStatusDot,
} from '@repo/custom-components';
import { Button, GenericSelectBox, InfoTooltip } from '@repo/devextreme';
import { custom } from 'devextreme/ui/dialog';
import notify from 'devextreme/ui/notify';
import {
    IFFirebirdConfig,
    IFFirebirdPutRequest,
    isFirebirdConfigTestable,
} from '@repo/api-contracts/erp';
import { firebirdCompanyService } from '@repo/erp-services/userContext/firebirdCompany.service';
import { ApiError } from '@repo/erp-api-client';
import { canDo } from '@repo/access';
import PERMISSIONS_CONSTANTS from '@repo/access';
import { useAuth } from '@/contexts/AuthContext';
import SectionHeader from '../../components/section/sectionHeader';
import { useCompaniesList } from '../components/useCompaniesList';
import { useCompanyQueryParam } from '../components/useCompanyQueryParam';
import { FIREBIRD_CHARSETS } from '../lib/constants';

type FirebirdFormState = {
    fdbDsn: string | null;
    fdbHost: string | null;
    fdbPath: string | null;
    fdbUser: string | null;
    fdbCharset: string | null;
    fdbPassword: string;
};

const FILLED = { stylingMode: 'filled' as const };

const emptyForm = (): FirebirdFormState => ({
    fdbDsn: null,
    fdbHost: null,
    fdbPath: null,
    fdbUser: null,
    fdbCharset: 'WIN1252',
    fdbPassword: '',
});

function configToForm(config: IFFirebirdConfig | null): FirebirdFormState {
    if (!config) return emptyForm();
    return {
        fdbDsn: config.fdbDsn,
        fdbHost: config.fdbHost,
        fdbPath: config.fdbPath,
        fdbUser: config.fdbUser,
        fdbCharset: config.fdbCharset,
        fdbPassword: '',
    };
}

function FirebirdClientInner() {
    const { token, permissions, isSuperAdmin } = useAuth();
    const { companies, loading: loadingCompanies } = useCompaniesList();
    const { companyId, setCompanyId } = useCompanyQueryParam();

    const formRef = useRef<any>(null);
    const [config, setConfig] = useState<IFFirebirdConfig | null>(null);
    const [formData, setFormData] = useState<FirebirdFormState>(emptyForm);
    const [loadingConfig, setLoadingConfig] = useState(false);
    const [saving, setSaving] = useState(false);
    const [testing, setTesting] = useState(false);
    const [passwordDirty, setPasswordDirty] = useState(false);

    const canModify = useMemo(() => {
        return Boolean(isSuperAdmin || (permissions && canDo('modify', PERMISSIONS_CONSTANTS.modifySysAdmin, permissions)));
    }, [isSuperAdmin, permissions]);

    const canTestConnection = Boolean(isSuperAdmin && isFirebirdConfigTestable(config));

    const changePasswordMode = useCallback(() => {
        const editor = formRef.current?.instance()?.getEditor('fdbPassword');
        if (!editor) return;
        const nextMode = editor.option('mode') === 'text' ? 'password' : 'text';
        editor.option('mode', nextMode);
        editor.getButton('password')?.option('icon', nextMode === 'text' ? 'eyeclose' : 'eyeopen');
    }, []);

    const passwordEditorOptions = useMemo(
        () => ({
            ...FILLED,
            mode: 'password' as const,
            placeholder: config?.fdbPasswordSet ? '••••••••' : 'Nuevo password',
            buttons: [
                {
                    name: 'password',
                    location: 'after' as const,
                    options: {
                        stylingMode: 'text' as const,
                        icon: 'eyeopen',
                        onClick: changePasswordMode,
                    },
                },
            ],
        }),
        [changePasswordMode, config?.fdbPasswordSet]
    );

    const charsetEditorOptions = useMemo(
        () => ({
            ...FILLED,
            dataSource: FIREBIRD_CHARSETS,
            displayExpr: 'name',
            valueExpr: 'id',
            searchEnabled: true,
            showClearButton: true,
            placeholder: 'Charset',
        }),
        []
    );

    const loadConfig = useCallback(async (id: string) => {
        if (!token) return;
        setLoadingConfig(true);
        try {
            const data = await firebirdCompanyService.getCompanyFirebird(id, token);
            setConfig(data);
            setFormData(configToForm(data));
            setPasswordDirty(false);
        } catch (err: any) {
            console.error(err);
            notify(err?.message || 'Error al obtener Firebird', 'error', 3500);
            setConfig(null);
            setFormData(emptyForm());
        } finally {
            setLoadingConfig(false);
        }
    }, [token]);

    useEffect(() => {
        if (companyId) {
            void loadConfig(companyId);
        } else {
            setConfig(null);
            setFormData(emptyForm());
            setPasswordDirty(false);
        }
    }, [companyId, loadConfig]);

    const buildPutBody = (current: FirebirdFormState, options?: { clearPassword?: boolean; clearAll?: boolean }): IFFirebirdPutRequest => {
        if (options?.clearAll) {
            return {
                fdbDsn: null,
                fdbHost: null,
                fdbPath: null,
                fdbUser: null,
                fdbCharset: null,
                fdbPassword: null,
            };
        }

        const body: IFFirebirdPutRequest = {
            fdbDsn: current.fdbDsn || null,
            fdbHost: current.fdbHost || null,
            fdbPath: current.fdbPath || null,
            fdbUser: current.fdbUser || null,
            fdbCharset: current.fdbCharset || null,
        };

        if (options?.clearPassword) {
            body.fdbPassword = null;
        } else if (passwordDirty && current.fdbPassword) {
            body.fdbPassword = current.fdbPassword;
        }

        return body;
    };

    const persist = async (body: IFFirebirdPutRequest, successMsg: string) => {
        if (!token || !companyId || !canModify) return;
        setSaving(true);
        try {
            const updated = await firebirdCompanyService.putCompanyFirebird(companyId, body, token);
            setConfig(updated);
            setFormData(configToForm(updated));
            setPasswordDirty(false);
            notify(successMsg, 'success', 2500);
        } catch (err: any) {
            console.error(err);
            notify(err?.message || 'No se pudo guardar Firebird', 'error', 4000);
        } finally {
            setSaving(false);
        }
    };

    const handleSave = async () => {
        const formInstance = formRef.current?.instance();
        const current = (formInstance?.option('formData') as FirebirdFormState) || formData;
        await persist(buildPutBody(current), 'Configuración Firebird guardada');
    };

    const handleClearPassword = async () => {
        const result = await custom({
            title: 'Limpiar password',
            messageHtml: '¿Eliminar el password Firebird configurado para esta compañía?',
            buttons: [
                { text: 'Cancelar', onClick: () => false },
                { text: 'Limpiar', onClick: () => true },
            ],
        }).show();
        if (!result) return;

        const formInstance = formRef.current?.instance();
        const current = (formInstance?.option('formData') as FirebirdFormState) || formData;
        await persist(buildPutBody(current, { clearPassword: true }), 'Password Firebird eliminado');
    };

    const handleClearAll = async () => {
        const result = await custom({
            title: 'Vaciar configuración',
            messageHtml: '¿Poner en null todos los campos Firebird (incl. password)? Sin credenciales fallan syncs / API legacy.',
            buttons: [
                { text: 'Cancelar', onClick: () => false },
                { text: 'Vaciar', onClick: () => true },
            ],
        }).show();
        if (!result) return;

        await persist(buildPutBody(formData, { clearAll: true }), 'Configuración Firebird vaciada');
    };

    const handleTestConnection = async () => {
        if (!token || !companyId || !canTestConnection) return;

        setTesting(true);
        try {
            const result = await firebirdCompanyService.testCompanyFirebird(companyId, token);
            if (result.ok && result.status === 'passed') {
                notify(
                    `${result.detail || 'Conexión OK'}${result.latencyMs ? ` (${result.latencyMs} ms)` : ''}`,
                    'success',
                    3500
                );
            } else {
                notify(result.detail || result.error || 'No se pudo conectar a Firebird', 'error', 5000);
            }
        } catch (err: any) {
            console.error(err);
            if (err instanceof ApiError && err.status === 422) {
                const missing = err.rawDetails?.detail?.missing;
                const missingLabel = Array.isArray(missing) && missing.length
                    ? ` Faltan: ${missing.join(', ')}.`
                    : '';
                notify(
                    `Configuración Firebird incompleta.${missingLabel} Completá y guardá antes de probar.`,
                    'error',
                    5000
                );
                return;
            }
            notify(err?.message || 'No se pudo probar la conexión Firebird', 'error', 4000);
        } finally {
            setTesting(false);
        }
    };

    return (
        <div className="flex flex-col w-full h-full gap-y-3 overflow-hidden">
            <SectionHeader title="SysAdmin · Firebird" />

            <GenericSectionCard variant="subtle" title="Compañía" className="w-full shrink-0">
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
            </GenericSectionCard>

            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain w-full">
                {!companyId ? (
                    <GenericEmpty
                        icon="dx-icon-fields"
                        title="Seleccioná una compañía"
                        description="Credenciales Firebird por compañía (syncs + API legacy)."
                        className="min-h-[280px]"
                    />
                ) : loadingConfig ? (
                    <GenericCardSkeleton title="Cargando Firebird…" rows={5} className="w-full" />
                ) : (
                    <GenericSectionCard
                        variant="subtle"
                        title="Configuración Firebird"
                        headerRight={
                            <div className="flex items-center gap-2">
                                {config ? (
                                    <GenericStatusDot
                                        label={config.fdbPasswordSet ? 'Password configurado' : 'Sin password'}
                                        dotColor={config.fdbPasswordSet ? 'bg-success' : 'bg-main/30'}
                                    />
                                ) : null}
                                <InfoTooltip content="El password nunca vuelve en claro desde la API. DSN es alternativa a host + path." />
                            </div>
                        }
                        className="w-full shrink-0"
                        bodyClassName="flex flex-col gap-3"
                    >
                        <Form
                            ref={formRef}
                            formData={formData}
                            onFieldDataChanged={(e) => {
                                if (!e.dataField) return;
                                setFormData((prev) => ({ ...prev, [e.dataField as string]: e.value }));
                                if (e.dataField === 'fdbPassword') {
                                    setPasswordDirty(Boolean(e.value));
                                }
                            }}
                            labelLocation="top"
                            colCount={4}
                            colCountByScreen={{ xs: 1, sm: 2, md: 4 }}
                            disabled={!canModify}
                            customizeItem={(item) => {
                                if (item.itemType && item.itemType !== 'simple') return;
                                item.editorOptions = { ...FILLED, ...(item.editorOptions || {}) };
                            }}
                        >
                            <SimpleItem
                                dataField="fdbDsn"
                                colSpan={4}
                                editorOptions={{ ...FILLED, placeholder: 'host:/path/db.fdb' }}
                            >
                                <Label text="DSN" />
                            </SimpleItem>
                            <SimpleItem
                                dataField="fdbHost"
                                editorOptions={{ ...FILLED, placeholder: 'hostname' }}
                            >
                                <Label text="Host" />
                            </SimpleItem>
                            <SimpleItem
                                dataField="fdbPath"
                                editorOptions={{ ...FILLED, placeholder: '/path/db.fdb' }}
                            >
                                <Label text="Path" />
                            </SimpleItem>
                            <SimpleItem
                                dataField="fdbUser"
                                editorOptions={{ ...FILLED, placeholder: 'Usuario' }}
                            >
                                <Label text="Usuario" />
                            </SimpleItem>
                            <SimpleItem
                                dataField="fdbCharset"
                                editorType="dxSelectBox"
                                editorOptions={charsetEditorOptions}
                            >
                                <Label text="Charset" />
                            </SimpleItem>
                            <SimpleItem
                                dataField="fdbPassword"
                                colSpan={2}
                                editorType="dxTextBox"
                                editorOptions={passwordEditorOptions}
                            >
                                <Label text="Password" />
                            </SimpleItem>
                        </Form>
                        <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-main/10">
                            <Button
                                text="Vaciar config"
                                stylingMode="outlined"
                                type="danger"
                                disabled={!canModify || saving || testing}
                                onClick={() => void handleClearAll()}
                            />
                            <Button
                                text="Limpiar password"
                                stylingMode="outlined"
                                disabled={!canModify || saving || testing || !config?.fdbPasswordSet}
                                onClick={() => void handleClearPassword()}
                            />
                            <Button
                                text={testing ? 'Probando…' : 'Probar conexión'}
                                stylingMode="outlined"
                                disabled={!canTestConnection || saving || testing}
                                onClick={() => void handleTestConnection()}
                            />
                            <Button
                                text="Guardar"
                                type="default"
                                disabled={!canModify || saving || testing}
                                onClick={() => void handleSave()}
                            />
                        </div>
                    </GenericSectionCard>
                )}
            </div>
        </div>
    );
}

export default function FirebirdClient() {
    return (
        <Suspense fallback={<GenericCardSkeleton title="Cargando…" rows={4} />}>
            <FirebirdClientInner />
        </Suspense>
    );
}
