'use client';

import { Suspense, useCallback, useMemo, useState } from 'react';
import {
    GenericCardSkeleton,
    GenericEmpty,
    GenericSectionCard,
    GenericStatusDot,
} from '@repo/custom-components';
import { Button, GenericSelectBox, InfoTooltip } from '@repo/devextreme';
import { RECOVERY_ENTITIES, type RecoveryEntityKey } from '@repo/recovery';
import { commonService } from '@repo/erp-services/common.service';
import { useAuth } from '@/contexts/AuthContext';
import TagBox from 'devextreme-react/tag-box';
import TextBox from 'devextreme-react/text-box';
import notify from 'devextreme/ui/notify';
import SectionHeader from '../../components/section/sectionHeader';
import { useCompaniesList } from '../components/useCompaniesList';
import { useCompanyQueryParam } from '../components/useCompanyQueryParam';

const PURGE_CONFIRM_PHRASE = 'PURGAR';

const ENTITY_OPTIONS = (Object.keys(RECOVERY_ENTITIES) as RecoveryEntityKey[])
    .map((key) => {
        const entity = RECOVERY_ENTITIES[key];
        return {
            key,
            schema: entity.schema,
            table: entity.table,
            label: `${entity.schema}.${entity.table}`,
        };
    })
    .sort((a, b) => a.label.localeCompare(b.label));

const SCHEMA_OPTIONS = Array.from(new Set(ENTITY_OPTIONS.map((e) => e.schema)))
    .sort()
    .map((schema) => ({ id: schema, text: schema }));

function notifyError(error: unknown, fallback: string) {
    notify(error instanceof Error && error.message ? error.message : fallback, 'error', 5000);
}

/** Papelera (restore / purge-one) + purga batch; batch siempre con company_id. */
function RecoveryClientInner() {
    const { token } = useAuth();
    const { companies, loading: loadingCompanies } = useCompaniesList();
    const { companyId, setCompanyId } = useCompanyQueryParam();

    const selectedCompany = useMemo(
        () => companies.find((c) => c.id === companyId) ?? null,
        [companies, companyId]
    );

    const [entityKey, setEntityKey] = useState<RecoveryEntityKey | null>(null);
    const [recordId, setRecordId] = useState('');
    const [oneBusy, setOneBusy] = useState(false);
    const [purgeOnePreview, setPurgeOnePreview] = useState<string | null>(null);

    const [selectedSchemas, setSelectedSchemas] = useState<string[]>([]);
    const [batchPreview, setBatchPreview] = useState<string | null>(null);
    const [batchConfirm, setBatchConfirm] = useState('');
    const [batchBusy, setBatchBusy] = useState(false);

    const selectedEntity = useMemo(
        () => ENTITY_OPTIONS.find((e) => e.key === entityKey) ?? null,
        [entityKey]
    );

    const canActOnOne = Boolean(token && selectedEntity && recordId.trim());
    const canRunBatch = Boolean(
        token && companyId && batchPreview && batchConfirm.trim() === PURGE_CONFIRM_PHRASE
    );

    const clearBatchConfirm = useCallback(() => {
        setBatchPreview(null);
        setBatchConfirm('');
    }, []);

    const handleRestore = useCallback(async () => {
        if (!token || !selectedEntity || !recordId.trim()) return;
        setOneBusy(true);
        setPurgeOnePreview(null);
        try {
            const res = await commonService.restore(
                selectedEntity.schema,
                selectedEntity.table,
                recordId.trim(),
                token
            );
            notify(res.message || 'Registro restaurado', 'success', 4000);
        } catch (error) {
            notifyError(error, 'No se pudo restaurar el registro');
        } finally {
            setOneBusy(false);
        }
    }, [token, selectedEntity, recordId]);

    const handleSimulatePurgeOne = useCallback(async () => {
        if (!token || !selectedEntity || !recordId.trim()) return;
        setOneBusy(true);
        try {
            const res = await commonService.purge(
                selectedEntity.schema,
                selectedEntity.table,
                recordId.trim(),
                token,
                { dryRun: true }
            );
            setPurgeOnePreview(
                res.message ||
                    `Simulación: ${selectedEntity.label} / ${recordId.trim()} (dry_run)`
            );
            notify('Simulación lista. Confirmá para purgar.', 'info', 4000);
        } catch (error) {
            setPurgeOnePreview(null);
            notifyError(error, 'No se pudo simular la purga');
        } finally {
            setOneBusy(false);
        }
    }, [token, selectedEntity, recordId]);

    const handleConfirmPurgeOne = useCallback(async () => {
        if (!token || !selectedEntity || !recordId.trim() || !purgeOnePreview) return;
        setOneBusy(true);
        try {
            const res = await commonService.purge(
                selectedEntity.schema,
                selectedEntity.table,
                recordId.trim(),
                token,
                { dryRun: false }
            );
            notify(res.message || 'Registro purgado', 'success', 4000);
            setPurgeOnePreview(null);
            setRecordId('');
        } catch (error) {
            notifyError(error, 'No se pudo purgar el registro');
        } finally {
            setOneBusy(false);
        }
    }, [token, selectedEntity, recordId, purgeOnePreview]);

    const handleSimulateBatch = useCallback(async () => {
        if (!token || !companyId) {
            notify('Seleccioná una compañía', 'error', 4000);
            return;
        }
        setBatchBusy(true);
        setBatchConfirm('');
        try {
            const res = await commonService.purgeRun(
                {
                    dryRun: true,
                    companyId,
                    schemas: selectedSchemas.length > 0 ? selectedSchemas : undefined,
                },
                token
            );
            setBatchPreview(
                [
                    res.message,
                    res.candidatesCount != null ? `Candidatos: ${res.candidatesCount}` : null,
                    res.schemas?.length ? `Schemas: ${res.schemas.join(', ')}` : null,
                ]
                    .filter(Boolean)
                    .join(' · ') || 'Simulación batch completada'
            );
            notify(`Simulación lista. Escribí ${PURGE_CONFIRM_PHRASE} para confirmar.`, 'info', 5000);
        } catch (error) {
            setBatchPreview(null);
            notifyError(error, 'No se pudo simular la purga batch');
        } finally {
            setBatchBusy(false);
        }
    }, [token, companyId, selectedSchemas]);

    const handleConfirmBatch = useCallback(async () => {
        if (!canRunBatch || !token || !companyId) return;
        setBatchBusy(true);
        try {
            const res = await commonService.purgeRun(
                {
                    dryRun: false,
                    companyId,
                    schemas: selectedSchemas.length > 0 ? selectedSchemas : undefined,
                },
                token
            );
            notify(
                [res.message, res.purgedCount != null ? `Purgados: ${res.purgedCount}` : null]
                    .filter(Boolean)
                    .join(' · ') || 'Purga batch ejecutada',
                'success',
                5000
            );
            clearBatchConfirm();
        } catch (error) {
            notifyError(error, 'No se pudo ejecutar la purga batch');
        } finally {
            setBatchBusy(false);
        }
    }, [canRunBatch, token, companyId, selectedSchemas, clearBatchConfirm]);

    return (
        <div className="flex flex-col w-full h-full gap-y-3 overflow-hidden">
            <SectionHeader title="SysAdmin · Papelera y purga" />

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
                        clearBatchConfirm();
                    }}
                />
            </GenericSectionCard>

            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain w-full">
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-3 items-start">
                    <GenericSectionCard
                        variant="subtle"
                        title="Papelera"
                        headerRight={
                            <InfoTooltip content="Restaurá o purgá un registro por entidad e ID. La purga exige simular antes de confirmar." />
                        }
                        className="w-full shrink-0"
                        bodyClassName="flex flex-col gap-3"
                    >
                        <GenericSelectBox
                            dataSource={ENTITY_OPTIONS}
                            value={entityKey ?? undefined}
                            valueExpr="key"
                            displayExpr="label"
                            searchEnabled
                            searchMode="contains"
                            searchExpr={['label', 'schema', 'table']}
                            placeholder="Entidad"
                            showClearButton
                            width="100%"
                            onValueChanged={(e) => {
                                if (!e.event) return;
                                setEntityKey((e.value as RecoveryEntityKey | null) ?? null);
                                setPurgeOnePreview(null);
                            }}
                        />
                        <TextBox
                            value={recordId}
                            stylingMode="filled"
                            placeholder="ID del registro"
                            onValueChanged={(e) => {
                                setRecordId(String(e.value ?? ''));
                                setPurgeOnePreview(null);
                            }}
                        />

                        {purgeOnePreview ? (
                            <p className="text-sm text-main/80 whitespace-pre-wrap m-0 rounded-dx bg-primary-950/40 border border-main/5 px-3 py-2">
                                {purgeOnePreview}
                            </p>
                        ) : null}

                        <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-main/10">
                            <Button
                                text="Restaurar"
                                type="default"
                                disabled={!canActOnOne || oneBusy}
                                onClick={() => void handleRestore()}
                            />
                            <Button
                                text="Simular purga"
                                stylingMode="contained"
                                disabled={!canActOnOne || oneBusy}
                                onClick={() => void handleSimulatePurgeOne()}
                            />
                            <Button
                                text="Confirmar purga"
                                type="danger"
                                stylingMode="contained"
                                disabled={!canActOnOne || oneBusy || !purgeOnePreview}
                                onClick={() => void handleConfirmPurgeOne()}
                            />
                        </div>
                    </GenericSectionCard>

                    {!companyId ? (
                        <GenericEmpty
                            icon="dx-icon-trash"
                            title="Seleccioná una compañía"
                            description="La purga masiva requiere company_id."
                            className="min-h-[280px]"
                        />
                    ) : (
                        <GenericSectionCard
                            variant="subtle"
                            title="Purga masiva"
                            headerRight={
                                <div className="flex items-center gap-2">
                                    <GenericStatusDot
                                        label={batchPreview ? 'Simulación lista' : 'Sin simular'}
                                        dotColor={batchPreview ? 'bg-warning' : 'bg-main/30'}
                                    />
                                    <InfoTooltip
                                        content={
                                            <>
                                                Irreversible. Simulá primero y escribí{' '}
                                                <strong>{PURGE_CONFIRM_PHRASE}</strong> para ejecutar
                                                sobre {selectedCompany?.name}.
                                            </>
                                        }
                                    />
                                </div>
                            }
                            className="w-full shrink-0"
                            bodyClassName="flex flex-col gap-3"
                        >
                            <TagBox
                                dataSource={SCHEMA_OPTIONS}
                                value={selectedSchemas}
                                valueExpr="id"
                                displayExpr="text"
                                showSelectionControls
                                applyValueMode="useButtons"
                                stylingMode="filled"
                                placeholder="Schemas (vacío = todos)"
                                onValueChanged={(e) => {
                                    setSelectedSchemas(
                                        Array.isArray(e.value) ? e.value.map(String) : []
                                    );
                                    clearBatchConfirm();
                                }}
                            />

                            {batchPreview ? (
                                <>
                                    <p className="text-sm text-main/80 whitespace-pre-wrap m-0 rounded-dx bg-primary-950/40 border border-main/5 px-3 py-2">
                                        {batchPreview}
                                    </p>
                                    <TextBox
                                        value={batchConfirm}
                                        stylingMode="filled"
                                        placeholder={`Escribí ${PURGE_CONFIRM_PHRASE}`}
                                        onValueChanged={(e) =>
                                            setBatchConfirm(String(e.value ?? ''))
                                        }
                                    />
                                </>
                            ) : null}

                            <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-main/10">
                                <Button
                                    text={batchBusy ? 'Simulando…' : 'Simular'}
                                    type="default"
                                    disabled={!token || !companyId || batchBusy}
                                    onClick={() => void handleSimulateBatch()}
                                />
                                <Button
                                    text="Ejecutar"
                                    type="danger"
                                    stylingMode="contained"
                                    disabled={!canRunBatch || batchBusy}
                                    onClick={() => void handleConfirmBatch()}
                                />
                            </div>
                        </GenericSectionCard>
                    )}
                </div>
            </div>
        </div>
    );
}

export default function RecoveryClient() {
    return (
        <Suspense fallback={<GenericCardSkeleton title="Cargando…" rows={4} />}>
            <RecoveryClientInner />
        </Suspense>
    );
}
