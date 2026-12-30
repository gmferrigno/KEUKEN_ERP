"use client";

import { customerAddressesService } from "@repo/erp-services/partners/customerAddresses.service";
import { customersService } from "@repo/erp-services/partners/customers.service";
import { countriesService } from "@repo/erp-services/location_services/countries.service";
import { statesService } from "@repo/erp-services/location_services/states.service";
import { citiesService } from "@repo/erp-services/location_services/cities.service";
import {
    IFCommercialPlatform,
    IFCustomerAddress,
    IFCustomerAddressCreate,
    IFCustomerAddressUpdate,
    IFOptionItem,
} from "@repo/api-contracts/erp";
import { commercialPlatformsService } from "@repo/erp-services/partners/commercialPlatforms.service";
import { priceListsService } from "@repo/erp-services/priceLists/priceLists.service";
import { paymentTermsService } from "@repo/erp-services/payments_services/paymentTerms.service";
import { useAuth } from "@/contexts/AuthContext";
import { GenericStatusDot } from "@repo/custom-components";
import { Button } from "@repo/devextreme";
import { Popup, Position, ToolbarItem } from "devextreme-react/popup";
import Form from "devextreme-react/form";
import notify from "devextreme/ui/notify";
import CustomStore from "devextreme/data/custom_store";
import {
    forwardRef,
    useCallback,
    useEffect,
    useImperativeHandle,
    useMemo,
    useRef,
    useState,
} from "react";
import { validateCustomerAddressTypeRules } from "../../../addressTypeRules";
import AddressLocationPicker from "../addressLocationPicker";
import AddressAuditSection from "./auditSection";
import AddressCommercialSection from "./commercialSection";
import { emptyForm, mapAddressToForm, needsExternalDeliveryAddress } from "./constants";
import AddressFormSkeletons from "./formSkeletons";
import AddressGeneralSection from "./generalSection";
import AddressLocationSection from "./locationSection";
import type {
    AddressFormData,
    AddressModalHandle,
    AddressModalMode,
    AddressModalProps,
} from "./types";
import AddressZonesSection from "./zonesSection";

export type {
    AddressInitialLocation,
    AddressModalHandle,
    AddressModalMode,
    AddressModalProps,
} from "./types";

const AddressModal = forwardRef<AddressModalHandle, AddressModalProps>(function AddressModal(
    {
        isOpen,
        onClose,
        onHidden,
        onSuccess,
        mode: modeProp,
        addressId,
        customerId,
        customerLabel,
        initialData,
        embedded = false,
        defaultType,
        initialLocation = null,
        seedData = null,
        extraDeliveryOptions = [],
        onTypesChange,
    },
    ref
) {
    const { token, currentCompany } = useAuth();
    const [isLoading, setIsLoading] = useState(false);
    const [isHydrated, setIsHydrated] = useState(false);
    const [formData, setFormData] = useState<AddressFormData>({ ...emptyForm });
    const [loadedAddress, setLoadedAddress] = useState<IFCustomerAddress | null>(null);
    const [countries, setCountries] = useState<any[]>([]);
    const [priceListOptions, setPriceListOptions] = useState<IFOptionItem[]>([]);
    const [paymentTermOptions, setPaymentTermOptions] = useState<IFOptionItem[]>([]);
    const [commercialPlatformOptions, setCommercialPlatformOptions] = useState<
        IFCommercialPlatform[]
    >([]);
    /** Coords para el mapa (fuera del Form para no remount/scroll). */
    const [mapCoords, setMapCoords] = useState<{
        lat: number | null;
        lng: number | null;
    }>({ lat: null, lng: null });
    const formRef = useRef<any>(null);
    const countriesRef = useRef<any[]>([]);
    // Refs (no useState): setState en el cascada re-renderiza el Form con formData
    // viejo y el SelectBox pierde la selección (mismo patrón que customerModal).
    const statesRef = useRef<any[]>([]);
    const citiesRef = useRef<any[]>([]);
    const apiDeliveryAddressesRef = useRef<{ id: string; label: string }[]>([]);
    const deliveryAddressesRef = useRef<{ id: string; label: string }[]>([]);
    const stateEditorRef = useRef<any>(null);
    const cityEditorRef = useRef<any>(null);
    const deliveryAddressEditorRef = useRef<any>(null);
    const customersCache = useRef<{ id: string; label: string; code?: string | null }[]>([]);
    const extraDeliveryOptionsRef = useRef(extraDeliveryOptions);
    extraDeliveryOptionsRef.current = extraDeliveryOptions;
    const onTypesChangeRef = useRef(onTypesChange);
    onTypesChangeRef.current = onTypesChange;

    const mode: AddressModalMode = modeProp ?? (addressId ? "edit" : "create");
    const isView = mode === "view";
    const isEdit = mode === "edit";
    const loadsExisting = isEdit || isView;
    const lockCustomer = Boolean(customerId) || embedded || isView;
    const isDeleted = Boolean(loadedAddress?.deletedAt);
    const createDefaultTypeKey = (defaultType?.length ? defaultType : emptyForm.type).join(",");
    const createDefaultType = useMemo(
        () => (defaultType?.length ? [...defaultType] : [...emptyForm.type]),
        // eslint-disable-next-line react-hooks/exhaustive-deps -- key estabiliza el array
        [createDefaultTypeKey]
    );

    const mapDeliveryAddressOption = (address: IFCustomerAddress) => ({
        id: address.id,
        label: address.code
            ? `${address.name} (${address.code})`
            : address.street
                ? `${address.name} — ${address.street}`
                : address.name,
    });

    const mergeDeliveryOptions = useCallback(
        (apiOptions: { id: string; label: string }[] = apiDeliveryAddressesRef.current) => {
            const extras = extraDeliveryOptionsRef.current || [];
            const extraIds = new Set(extras.map((item) => item.id));
            return [...extras, ...apiOptions.filter((item) => !extraIds.has(item.id))];
        },
        []
    );

    const syncDeliveryAddressRequirement = useCallback(
        (types: string[] | null | undefined) => {
            const nextTypes = Array.isArray(types) ? types : [];
            onTypesChangeRef.current?.(nextTypes);

            const needsDelivery = needsExternalDeliveryAddress(nextTypes);
            const options = mergeDeliveryOptions();
            deliveryAddressesRef.current = options;
            const form = formRef.current?.instance();
            if (!isView && !needsDelivery) {
                form?.updateData("deliveryAddressId", null);
            }
            // Obligatorio solo si hay opciones. Sin entregas (wizard) se difiere el vínculo.
            const canSelectDelivery = !isView && needsDelivery && options.length > 0;
            // deliveryAddressId vive en el Form secundario; itemOption del primario no aplica.
            // El required efectivo se valida en buildCreatePayload; acá sync editor disabled.
            form?.itemOption("deliveryAddressId", "isRequired", canSelectDelivery);
            deliveryAddressEditorRef.current?.option({
                dataSource: options,
                disabled: isView || !needsDelivery,
                readOnly: isView,
                placeholder:
                    needsDelivery && options.length === 0
                        ? "Primero agregue una dirección de entrega"
                        : "Seleccione una dirección de entrega...",
                noDataText:
                    "No hay direcciones de entrega. Agrégue una y vuelva a editar si hace falta.",
            });
        },
        [isView, mergeDeliveryOptions]
    );

    const refreshDeliveryOptions = useCallback(
        (types?: string[] | null) => {
            const currentTypes =
                types ??
                formRef.current?.instance()?.option("formData")?.type ??
                formData.type;
            syncDeliveryAddressRequirement(currentTypes);
        },
        [formData.type, syncDeliveryAddressRequirement]
    );

    const loadDeliveryAddresses = useCallback(
        async (targetCustomerId?: string | null) => {
            apiDeliveryAddressesRef.current = [];
            deliveryAddressesRef.current = mergeDeliveryOptions([]);
            deliveryAddressEditorRef.current?.option(
                "dataSource",
                deliveryAddressesRef.current
            );

            if (!token || !targetCustomerId) {
                refreshDeliveryOptions();
                return;
            }

            try {
                const response = await customerAddressesService.getByCustomer(
                    targetCustomerId,
                    token,
                    currentCompany?.id,
                    { limit: 200, offset: 0 }
                );
                const options = (response.items || [])
                    .filter((address) => address.type?.includes("delivery"))
                    .filter((address) => !addressId || address.id !== addressId)
                    .map(mapDeliveryAddressOption);

                apiDeliveryAddressesRef.current = options;
                refreshDeliveryOptions();
            } catch (error) {
                console.error("Error loading delivery addresses:", error);
                apiDeliveryAddressesRef.current = [];
                refreshDeliveryOptions();
            }
        },
        [
            addressId,
            currentCompany?.id,
            mergeDeliveryOptions,
            refreshDeliveryOptions,
            token,
        ]
    );

    const handleCustomerChanged = useCallback(
        (nextCustomerId: string | null) => {
            void loadDeliveryAddresses(nextCustomerId);
            const types = formRef.current?.instance()?.option("formData")?.type;
            syncDeliveryAddressRequirement(types);
        },
        [loadDeliveryAddresses, syncDeliveryAddressRequirement]
    );

    const handleTypesChanged = useCallback(
        (types: string[]) => {
            syncDeliveryAddressRequirement(types);
        },
        [syncDeliveryAddressRequirement]
    );

    const handleCoordsChanged = useCallback(
        (coords: { lat: number | null; lng: number | null }) => {
            setMapCoords(coords);
        },
        []
    );

    const customersDataSource = useMemo(() => {
        return new CustomStore({
            key: "id",
            load: async (loadOptions: any) => {
                if (!token || !currentCompany?.id) {
                    return { data: [], totalCount: 0 };
                }
                try {
                    const response = await customersService.getOptions(
                        {
                            limit: 50,
                            offset: loadOptions.skip || 0,
                            q: loadOptions.searchValue || undefined,
                            companyId: currentCompany.id,
                            active: true,
                        },
                        token
                    );
                    response.items.forEach((item) => {
                        if (!customersCache.current.find((c) => c.id === item.id)) {
                            customersCache.current.push(item);
                        }
                    });
                    return {
                        data: response.items,
                        totalCount: response.metadata.totalItems,
                    };
                } catch {
                    return { data: [], totalCount: 0 };
                }
            },
            byKey: async (key: string) => {
                if (!key) return null;
                const found = customersCache.current.find((c) => c.id === key);
                if (found) return found;
                try {
                    const customer = await customersService.getById(
                        key,
                        token!,
                        currentCompany?.id
                    );
                    const option = {
                        id: customer.id,
                        label: customer.name,
                        code: customer.code,
                    };
                    customersCache.current.push(option);
                    return option;
                } catch {
                    return { id: key, label: key };
                }
            },
        });
    }, [token, currentCompany?.id]);

    useEffect(() => {
        if (!token) return;
        countriesService
            .getAll(token, false, true)
            .then((res) => {
                const items = res.items || [];
                countriesRef.current = items;
                setCountries(items);
            })
            .catch(() => {
                countriesRef.current = [];
                setCountries([]);
            });
    }, [token]);

    useEffect(() => {
        if (!isOpen || !token || !currentCompany?.id) {
            setPriceListOptions([]);
            setPaymentTermOptions([]);
            setCommercialPlatformOptions([]);
            return;
        }

        let cancelled = false;

        priceListsService
            .getOptions(
                {
                    companyId: currentCompany.id,
                    operation: "sale",
                    state: "active",
                    limit: 200,
                },
                token
            )
            .then((res) => {
                if (!cancelled) setPriceListOptions(res?.items || []);
            })
            .catch((error) => {
                console.error("Error loading price lists:", error);
                if (!cancelled) setPriceListOptions([]);
            });

        paymentTermsService
            .getOptions({ companyId: currentCompany.id, limit: 200 }, token)
            .then((res) => {
                if (!cancelled) setPaymentTermOptions(res?.items || []);
            })
            .catch((error) => {
                console.error("Error loading payment terms:", error);
                if (!cancelled) setPaymentTermOptions([]);
            });

        commercialPlatformsService
            .getAll(
                { companyId: currentCompany.id, limit: 200, offset: 0, active: true },
                token
            )
            .then((res) => {
                if (!cancelled) setCommercialPlatformOptions(res?.items || []);
            })
            .catch((error) => {
                console.error("Error loading commercial platforms:", error);
                if (!cancelled) setCommercialPlatformOptions([]);
            });

        return () => {
            cancelled = true;
        };
    }, [isOpen, token, currentCompany?.id]);

    const ensureCountries = async (): Promise<any[]> => {
        if (countriesRef.current.length) return countriesRef.current;
        if (!token) return [];
        try {
            const res = await countriesService.getAll(token, false, true);
            const items = res.items || [];
            countriesRef.current = items;
            setCountries(items);
            return items;
        } catch {
            countriesRef.current = [];
            setCountries([]);
            return [];
        }
    };

    const loadLocationCascade = async (
        countryId?: string | null,
        stateId?: string | null
    ) => {
        statesRef.current = [];
        citiesRef.current = [];

        if (!token || !countryId) return;

        const countryList = await ensureCountries();
        const country =
            countryList.find((c) => c.id === countryId) ||
            (await countriesService
                .getAll(token, false, true)
                .then((r) => r.items.find((c) => c.id === countryId)));

        if (!country?.code) return;

        const statesRes = await statesService
            .getAll(token, country.code, false, true)
            .catch(() => ({ items: [] }));
        statesRef.current = statesRes.items || [];

        if (stateId) {
            const citiesRes = await citiesService
                .getAll(token, stateId, false, true)
                .catch(() => ({ items: [] }));
            citiesRef.current = citiesRes.items || [];
        }
    };

    useEffect(() => {
        if (!isOpen || !token) {
            setIsHydrated(false);
            return;
        }

        let cancelled = false;

        const hydrate = async () => {
            setIsHydrated(false);
            setIsLoading(true);

            try {
                if (loadsExisting && addressId) {
                    const targetCustomerId =
                        customerId || initialData?.customerId || null;

                    let address: IFCustomerAddress | null = null;

                    if (targetCustomerId) {
                        try {
                            address = await customerAddressesService.getById(
                                targetCustomerId,
                                addressId,
                                token,
                                currentCompany?.id
                            );
                        } catch (error) {
                            console.error(
                                "Error fetching address by id, falling back to grid row:",
                                error
                            );
                        }
                    }

                    if (!address && initialData) {
                        address = initialData;
                    }

                    if (!address) {
                        notify(
                            isView
                                ? "No se pudo cargar el detalle de la dirección"
                                : "No se pudo cargar la dirección para editar",
                            "error",
                            3500
                        );
                        onClose();
                        return;
                    }

                    if (cancelled) return;

                    await ensureCountries();
                    await loadLocationCascade(address.countryId, address.stateId);
                    if (cancelled) return;
                    setLoadedAddress(address);
                    setFormData(mapAddressToForm(address));
                    await loadDeliveryAddresses(address.customerId);
                    if (cancelled) return;
                    setIsHydrated(true);
                    return;
                }

                statesRef.current = [];
                citiesRef.current = [];
                apiDeliveryAddressesRef.current = [];
                deliveryAddressesRef.current = mergeDeliveryOptions([]);
                setLoadedAddress(null);
                const initialType = [...createDefaultType];
                const location = initialLocation || {};
                const seed = seedData || {};
                const nextForm: AddressFormData = {
                    ...emptyForm,
                    customerId: customerId || "",
                    type: seed.type?.length ? [...seed.type] : initialType,
                    name: seed.name ?? "",
                    code: seed.code ?? "",
                    street: seed.street ?? "",
                    countryId: seed.countryId ?? location.countryId ?? null,
                    stateId: seed.stateId ?? location.stateId ?? null,
                    cityId: seed.cityId ?? location.cityId ?? null,
                    zip: seed.zip ?? location.zip ?? "",
                    geoLat: seed.geoLat ?? null,
                    geoLon: seed.geoLon ?? null,
                    active: seed.active ?? true,
                    deliveryAddressId: seed.deliveryAddressId ?? null,
                    accountId: seed.accountId ?? null,
                    creditLimit: seed.creditLimit ?? null,
                    pricelistId: seed.pricelistId ?? null,
                    paymentTermId: seed.paymentTermId ?? null,
                    salesChannelId: seed.salesChannelId ?? null,
                    commercialPlatformId: seed.commercialPlatformId ?? null,
                };

                await ensureCountries();
                if (nextForm.countryId) {
                    await loadLocationCascade(nextForm.countryId, nextForm.stateId);
                }

                if (cancelled) return;
                setFormData(nextForm);

                await loadDeliveryAddresses(customerId || null);
                if (cancelled) return;
                setIsHydrated(true);
            } finally {
                if (!cancelled) setIsLoading(false);
            }
        };

        void hydrate();
        return () => {
            cancelled = true;
        };
        // hydrate deps: callbacks estables vía refs / loadDeliveryAddresses
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [
        isOpen,
        addressId,
        customerId,
        token,
        loadsExisting,
        isView,
        initialData,
        createDefaultType,
        initialLocation,
        seedData,
    ]);

    useEffect(() => {
        if (!isOpen || !isHydrated) return;

        const types =
            formRef.current?.instance()?.option("formData")?.type ?? formData.type;

        const frame = requestAnimationFrame(() => {
            stateEditorRef.current?.option("dataSource", statesRef.current);
            stateEditorRef.current?.option("disabled", !formData.countryId);
            cityEditorRef.current?.option("dataSource", citiesRef.current);
            cityEditorRef.current?.option("disabled", !formData.stateId);
            syncDeliveryAddressRequirement(types);
        });

        return () => cancelAnimationFrame(frame);
    }, [
        isOpen,
        isHydrated,
        formData.countryId,
        formData.stateId,
        formData.type,
        syncDeliveryAddressRequirement,
    ]);

    useEffect(() => {
        if (!isOpen || !isHydrated) return;
        const types =
            formRef.current?.instance()?.option("formData")?.type ?? formData.type;
        syncDeliveryAddressRequirement(types);
    }, [isOpen, isHydrated, extraDeliveryOptions, formData.type, syncDeliveryAddressRequirement]);

    const readCurrentFormData = () => ({
        ...formData,
        ...(formRef.current?.instance()?.option("formData") || {}),
    });

    const buildCreatePayload = (
        currentData: ReturnType<typeof readCurrentFormData>,
        options?: {
            requireCustomerId?: boolean;
            allowDeferredDeliveryLink?: boolean;
        }
    ): IFCustomerAddressCreate | null => {
        const requireCustomerId = options?.requireCustomerId ?? true;
        const allowDeferredDeliveryLink = options?.allowDeferredDeliveryLink ?? false;

        const validation = formRef.current?.instance().validate();
        if (!validation?.isValid) {
            notify("Por favor complete los campos requeridos", "warning", 3000);
            return null;
        }

        if (requireCustomerId && !currentData.customerId) {
            notify("Seleccione un cliente", "warning", 3000);
            return null;
        }

        if (!currentData.type?.length) {
            notify("Seleccione al menos un tipo de dirección", "warning", 3000);
            return null;
        }

        const requiresDeliveryAddress = needsExternalDeliveryAddress(currentData.type);
        const deliveryOptions = mergeDeliveryOptions();
        if (requiresDeliveryAddress && !currentData.deliveryAddressId) {
            const canDefer =
                allowDeferredDeliveryLink && deliveryOptions.length === 0;
            if (!canDefer) {
                notify(
                    deliveryOptions.length === 0
                        ? "Si el tipo incluye Ventas (sin Entrega), debe indicar la dirección de entrega"
                        : "Seleccione la dirección de entrega para esta dirección de Ventas",
                    "warning",
                    3500
                );
                return null;
            }
        }

        const deliveryAddressId = requiresDeliveryAddress
            ? currentData.deliveryAddressId
            : null;

        return {
            name: currentData.name,
            code: currentData.code || null,
            type: currentData.type,
            street: currentData.street || null,
            countryId: currentData.countryId,
            stateId: currentData.stateId,
            cityId: currentData.cityId,
            zip: currentData.zip || null,
            geoLat: currentData.geoLat,
            geoLon: currentData.geoLon,
            active: currentData.active,
            deliveryAddressId,
            accountId: currentData.accountId,
            creditLimit: currentData.creditLimit,
            pricelistId: currentData.pricelistId,
            paymentTermId: currentData.paymentTermId,
            salesChannelId: currentData.salesChannelId,
            commercialPlatformId: currentData.commercialPlatformId,
        };
    };

    const validateAgainstExistingAddresses = async (
        payload: IFCustomerAddressCreate,
        targetCustomerId: string
    ): Promise<boolean> => {
        if (!token) return false;

        try {
            const response = await customerAddressesService.getByCustomer(
                targetCustomerId,
                token,
                currentCompany?.id,
                { limit: 200, offset: 0 }
            );
            const others = (response.items || [])
                .filter((address) => !addressId || address.id !== addressId)
                .map((address) => ({
                    name: address.name,
                    type: address.type,
                    deliveryAddressId: address.deliveryAddressId,
                }));

            const ruleError = validateCustomerAddressTypeRules([
                ...others,
                {
                    name: payload.name,
                    type: payload.type,
                    deliveryAddressId: payload.deliveryAddressId,
                },
            ]);

            if (ruleError) {
                notify(ruleError, "warning", 4500);
                return false;
            }
            return true;
        } catch (error) {
            console.error("Error validating address type rules:", error);
            notify("No se pudieron validar las reglas de tipo de dirección", "error", 3000);
            return false;
        }
    };

    const getValidatedCreateData = async (): Promise<IFCustomerAddressCreate | null> => {
        const currentData = readCurrentFormData();
        return buildCreatePayload(currentData, {
            requireCustomerId: false,
            allowDeferredDeliveryLink: embedded,
        });
    };

    const isBlank = () => {
        const currentData = readCurrentFormData();
        return (
            !String(currentData.name || "").trim() &&
            !String(currentData.street || "").trim() &&
            !String(currentData.code || "").trim()
        );
    };

    const handleSave = async (): Promise<boolean> => {
        if (!token || isView) return false;

        const currentData = readCurrentFormData();
        const createData = buildCreatePayload(currentData, { requireCustomerId: true });
        if (!createData) return false;

        const okRules = await validateAgainstExistingAddresses(
            createData,
            currentData.customerId
        );
        if (!okRules) return false;

        setIsLoading(true);
        try {
            if (isEdit && addressId) {
                const updateData: IFCustomerAddressUpdate = { ...createData };
                await customerAddressesService.update(
                    currentData.customerId,
                    addressId,
                    updateData,
                    token,
                    currentCompany?.id
                );
                notify("Dirección actualizada exitosamente", "success", 3000);
            } else {
                await customerAddressesService.create(
                    currentData.customerId,
                    createData,
                    token,
                    currentCompany?.id
                );
                notify("Dirección creada exitosamente", "success", 3000);
            }
            onSuccess?.();
            if (!embedded) onClose();
            return true;
        } catch (error) {
            console.error("Error saving address:", error);
            notify(
                error instanceof Error ? error.message : "Error al guardar dirección",
                "error",
                3000
            );
            return false;
        } finally {
            setIsLoading(false);
        }
    };

    const handlePopupHidden = useCallback(() => {
        setFormData({ ...emptyForm });
        setLoadedAddress(null);
        setMapCoords({ lat: null, lng: null });
        setIsHydrated(false);
        statesRef.current = [];
        citiesRef.current = [];
        deliveryAddressesRef.current = [];
        formRef.current?.instance()?.resetValues?.();
        onHidden?.();
    }, [onHidden]);

    const zones = loadedAddress?.zones ?? [];

    const renderTitle = () => (
        <div className="w-full flex items-center justify-between gap-2 min-w-0">
            <div className="flex flex-col gap-0.5 min-w-0">
                <span className="font-semibold text-base truncate">
                    {isView
                        ? loadedAddress?.name ||
                        initialData?.name ||
                        "Detalle de la dirección"
                        : isEdit
                            ? "Editar Dirección"
                            : "Nueva Dirección"}
                </span>
                {(customerLabel || loadedAddress?.customerId || customerId) && (
                    <span className="text-[11px] text-main/60 truncate">
                        {customerLabel || loadedAddress?.customerId || customerId}
                    </span>
                )}
            </div>
            {loadsExisting && loadedAddress && (
                <div className="flex items-center gap-3 shrink-0">
                    <GenericStatusDot
                        label={loadedAddress.active ? "Activo" : "Inactivo"}
                        dotColor={
                            loadedAddress.active ? "bg-emerald-500" : "bg-main/40"
                        }
                    />
                    {isDeleted && (
                        <GenericStatusDot label="Borrado" dotColor="bg-red-500" />
                    )}
                </div>
            )}
        </div>
    );

    useImperativeHandle(ref, () => ({
        submit: handleSave,
        getValidatedCreateData,
        isBlank,
    }));

    const handleLocationChange = useCallback(
        (
            coords: { lat: number; lng: number },
            options?: { commit?: boolean }
        ) => {
            const form = formRef.current?.instance();
            form?.updateData("geoLat", coords.lat);
            form?.updateData("geoLon", coords.lng);
            if (options?.commit !== false) {
                setMapCoords({ lat: coords.lat, lng: coords.lng });
            }
        },
        []
    );

    const syncSecondaryFormField = useCallback((e: any) => {
        if (!e?.dataField) return;
        formRef.current?.instance()?.updateData(e.dataField, e.value);
    }, []);

    useEffect(() => {
        if (!isHydrated) return;
        setMapCoords({
            lat: formData.geoLat ?? null,
            lng: formData.geoLon ?? null,
        });
    }, [isHydrated, formData.geoLat, formData.geoLon]);

    const formContent = (
        <div
            className={
                embedded
                    ? "flex flex-col gap-3"
                    : "flex flex-col gap-3 p-2 h-full overflow-y-auto custom-scrollbar"
            }
        >
            {!isHydrated ? (
                <AddressFormSkeletons />
            ) : (
                <>
                    <Form
                        ref={formRef}
                        formData={formData}
                        readOnly={isView}
                        labelLocation="top"
                        showValidationSummary={!isView}
                        colCount={1}
                    >
                        <AddressGeneralSection
                            isView={isView}
                            isEdit={isEdit}
                            embedded={embedded}
                            lockCustomer={lockCustomer}
                            formRef={formRef}
                            customersDataSource={customersDataSource}
                            onCustomerChanged={handleCustomerChanged}
                            onTypesChanged={handleTypesChanged}
                        />
                        <AddressLocationSection
                            isView={isView}
                            formRef={formRef}
                            token={token}
                            countries={countries}
                            hasCountry={Boolean(formData.countryId)}
                            hasState={Boolean(formData.stateId)}
                            statesRef={statesRef}
                            citiesRef={citiesRef}
                            stateEditorRef={stateEditorRef}
                            cityEditorRef={cityEditorRef}
                            onCoordsChanged={handleCoordsChanged}
                        />
                    </Form>

                    <Form
                        formData={formData}
                        readOnly={isView}
                        labelLocation="top"
                        colCount={1}
                        onFieldDataChanged={isView ? undefined : syncSecondaryFormField}
                    >
                        <AddressCommercialSection
                            isView={isView}
                            formRef={formRef}
                            deliveryAddressEditorRef={deliveryAddressEditorRef}
                            deliveryAddressesRef={deliveryAddressesRef}
                            priceListOptions={priceListOptions}
                            paymentTermOptions={paymentTermOptions}
                            commercialPlatformOptions={commercialPlatformOptions}
                        />
                    </Form>

                    {loadsExisting && <AddressZonesSection zones={zones} />}

                    {isDeleted && loadedAddress && (
                        <AddressAuditSection
                            deletedAt={loadedAddress.deletedAt}
                            deletedByName={loadedAddress.deletedByName}
                        />
                    )}
                    
                    <AddressLocationPicker
                        latitude={mapCoords.lat}
                        longitude={mapCoords.lng}
                        onChange={isView ? () => undefined : handleLocationChange}
                        defaultOpen={!isView}
                    />
                </>
            )}
        </div>
    );

    if (embedded) {
        if (!isOpen) return null;
        return formContent;
    }

    return (
        <Popup
            visible={isOpen}
            onHiding={onClose}
            onHidden={handlePopupHidden}
            dragEnabled={false}
            hideOnOutsideClick={true}
            showCloseButton={true}
            showTitle={true}
            titleRender={renderTitle}
            width={720}
            height={isView ? "auto" : 620}
            maxHeight="90vh"
            className="custom-popup"
            deferRendering={false}
            onShown={(e) => {
                e.component.repaint();
            }}
        >
            <Position at="center" my="center" />
            {formContent}
            <ToolbarItem toolbar="bottom" location="after">
                <Button
                    text={isView ? "Cerrar" : "Cancelar"}
                    onClick={onClose}
                    disabled={isLoading || (!isView && !isHydrated)}
                    stylingMode={isView ? "contained" : "text"}
                    type="normal"
                    className={isView ? undefined : "!rounded-dx !bg-main/10"}
                />
            </ToolbarItem>
            {!isView && (
                <ToolbarItem toolbar="bottom" location="after">
                    <Button
                        type="default"
                        text="Guardar"
                        stylingMode="contained"
                        onClick={() => {
                            void handleSave();
                        }}
                        disabled={isLoading || !isHydrated}
                        className="!bg-focus-300 shadow-lg shadow-black/20 !text-variant"
                    />
                </ToolbarItem>
            )}
        </Popup>
    );
});

export default AddressModal;
