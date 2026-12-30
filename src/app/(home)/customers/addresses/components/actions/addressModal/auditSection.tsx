"use client";

import { FormSectionCard } from "@repo/devextreme";
import Form, { Item } from "devextreme-react/form";
import React, { useMemo } from "react";
import { ADDRESS_FIELD_LABELS } from "./constants";

export type AddressAuditSectionProps = {
    deletedAt?: string | Date | null;
    deletedByName?: string | null;
};

const READONLY_EDITOR = { stylingMode: "filled" as const, readOnly: true };

/** Form propio (fuera del form principal): auditoría de soft-delete. */
const AddressAuditSection = ({
    deletedAt,
    deletedByName,
}: AddressAuditSectionProps) => {
    const formData = useMemo(
        () => ({
            deletedAt: deletedAt
                ? new Date(deletedAt).toLocaleString()
                : "Sin dato",
            deletedByName: deletedByName || "Sin dato",
        }),
        [deletedAt, deletedByName]
    );

    return (
        <Form formData={formData} readOnly labelLocation="top" colCount={1}>
            <FormSectionCard title="Auditoría de borrado" colSpan={1} bodyColCount={2}>
                <Item
                    dataField="deletedAt"
                    editorType="dxTextBox"
                    label={ADDRESS_FIELD_LABELS.deletedAt}
                    editorOptions={READONLY_EDITOR}
                />
                <Item
                    dataField="deletedByName"
                    editorType="dxTextBox"
                    label={ADDRESS_FIELD_LABELS.deletedByName}
                    editorOptions={READONLY_EDITOR}
                />
            </FormSectionCard>
        </Form>
    );
};

export default React.memo(AddressAuditSection);
