import { memo, useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useRegion } from "../../../../shared/api/hooks/useRegion/useRegion";
import { useUser } from "../../../../shared/api/hooks/useRegister";
import { useApiNotification } from "../../../../shared/hooks/useApiNotification";
import {
  HeadphonesIcon,
  MapPin,
  Check,
  X,
  UserPlus,
  Phone,
  Loader2,
  CheckCheck,
} from "../../../../shared/ui/icons";
import { Button, TONE_SOFT, cx } from "../../../../shared/ui/bp";

/*
 * «Okean» (dizayn «BLogistAssign»): ichki bloklar `%IN%`, tanlangan logist
 * va viloyat — moviy (teal) chegara + och fon.
 */
const INNER =
  "flex flex-col rounded-bp-in border border-bp-border bg-bp-card-2 p-3.5";
const PICK_ON =
  "border-teal-600 bg-teal-100 dark:border-teal-300 dark:bg-teal-500/15";
const PICK_OFF = "border-bp-border bg-bp-card hover:border-bp-line-hover";

const LogistAssignment = () => {
  const { t } = useTranslation(["regions"]);
  const navigate = useNavigate();
  const { getRegionsWithLogist, bulkAssignLogist, assignLogist } = useRegion();
  const { getLogists } = useUser();
  const { handleApiError, handleSuccess } = useApiNotification();

  const { data: regionsData, isLoading: regionsLoading } = getRegionsWithLogist();
  const { data: logistsData, isLoading: logistsLoading } = getLogists();

  const [selectedLogist, setSelectedLogist] = useState<string | null>(null);
  const [selectedRegions, setSelectedRegions] = useState<Set<string>>(new Set());
  const [isSaving, setIsSaving] = useState(false);

  const regions = regionsData?.data || [];
  const logists = logistsData?.data || [];

  const currentLogistRegions = useMemo(() => {
    if (!selectedLogist) return new Set<string>();
    return new Set(
      regions
        .filter((r: any) => r.logist_id === selectedLogist)
        .map((r: any) => r.id)
    );
  }, [selectedLogist, regions]);

  const handleSelectLogist = (logistId: string) => {
    setSelectedLogist(logistId);
    const logistRegions = regions
      .filter((r: any) => r.logist_id === logistId)
      .map((r: any) => r.id);
    setSelectedRegions(new Set(logistRegions));
  };

  const toggleRegion = (regionId: string) => {
    setSelectedRegions((prev) => {
      const next = new Set(prev);
      if (next.has(regionId)) {
        next.delete(regionId);
      } else {
        next.add(regionId);
      }
      return next;
    });
  };

  const selectAllRegions = () => {
    setSelectedRegions(new Set(regions.map((r: any) => r.id)));
  };

  const deselectAllRegions = () => {
    setSelectedRegions(new Set());
  };

  const handleSave = () => {
    if (!selectedLogist) return;
    setIsSaving(true);

    bulkAssignLogist.mutate(
      {
        logist_id: selectedLogist,
        region_ids: Array.from(selectedRegions),
      },
      {
        onSuccess: () => {
          handleSuccess(t("logistSuccess"));
          setIsSaving(false);
        },
        onError: (err: any) => {
          handleApiError(err, t("logistError"));
          setIsSaving(false);
        },
      }
    );
  };

  const handleRemoveLogist = (regionId: string) => {
    assignLogist.mutate(
      { regionId, logist_id: null },
      {
        onSuccess: () => {
          handleSuccess(t("logistRemoved"));
          // Tanlangan logistning o'z viloyati bo'lsa — belgisi ham olinadi,
          // aks holda «Saqlash» uni qayta biriktirib yuborardi.
          setSelectedRegions((prev) => {
            if (!prev.has(regionId)) return prev;
            const next = new Set(prev);
            next.delete(regionId);
            return next;
          });
        },
        onError: (err: any) => {
          handleApiError(err, t("errorOccurred"));
        },
      }
    );
  };

  const hasChanges = useMemo(() => {
    if (!selectedLogist) return false;
    const current = currentLogistRegions;
    if (current.size !== selectedRegions.size) return true;
    for (const id of selectedRegions) {
      if (!current.has(id)) return true;
    }
    return false;
  }, [selectedLogist, currentLogistRegions, selectedRegions]);

  const formatPhone = (phone: string) => {
    const cleaned = phone?.replace(/\D/g, "") || "";
    if (cleaned.startsWith("998") && cleaned.length === 12) {
      return `+998 (${cleaned.slice(3, 5)}) ${cleaned.slice(5, 8)}-${cleaned.slice(8, 10)}-${cleaned.slice(10, 12)}`;
    }
    return phone;
  };

  if (regionsLoading || logistsLoading) {
    return (
      <div className="h-full flex items-center justify-center py-16">
        <Loader2 className="size-8 animate-spin text-bp-brand" />
      </div>
    );
  }

  return (
    <div>
      <div className="flex flex-col gap-[18px]">
        {/* Header */}
        <div className="flex items-center gap-3">
          <div className="bp-primary flex size-10 shrink-0 items-center justify-center rounded-[10px] max-md:size-9">
            <HeadphonesIcon className="size-5 max-md:size-[18px]" />
          </div>
          <div className="flex min-w-0 flex-col gap-0.5">
            <h1 className="m-0 text-lg font-bold leading-tight tracking-[-0.02em] text-bp-text">
              {t("logistTitle")}
            </h1>
            <p className="m-0 text-[13px] text-bp-muted">
              {t("logistSubtitle")}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          {/* Logistlar ro'yxati */}
          <div className={cx(INNER, "gap-2.5")}>
            <h2 className="m-0 flex items-center gap-2 text-sm font-bold text-bp-text">
              <HeadphonesIcon className="size-4" />
              {t("logistsHeader")} ({logists.length})
            </h2>

            {logists.length === 0 ? (
              <div className="py-8 text-center">
                <HeadphonesIcon className="mx-auto mb-3 size-12 text-bp-faint" />
                <p className="mb-3 text-sm text-bp-muted">
                  {t("noLogists")}
                </p>
                <Button
                  variant="soft"
                  onClick={() => navigate("/all-users/create-user/logist")}
                  className="max-md:h-12 max-md:w-full"
                >
                  <UserPlus />
                  {t("createLogist")}
                </Button>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-1">
                {logists.map((logist: any) => (
                  <button
                    key={logist.id}
                    onClick={() => handleSelectLogist(logist.id)}
                    className={`bp-focus w-full cursor-pointer rounded-bp-in border-2 px-3 py-2.5 text-left transition-colors max-md:min-h-14 max-md:py-2 ${
                      selectedLogist === logist.id
                        ? PICK_ON
                        : PICK_OFF
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div
                        className={`flex size-9 shrink-0 items-center justify-center rounded-bp-seg ${
                          selectedLogist === logist.id
                            ? "bg-teal-600 text-white dark:bg-teal-300 dark:text-slate-900"
                            : TONE_SOFT.teal
                        }`}
                      >
                        <HeadphonesIcon className="size-4" />
                      </div>
                      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <p className="m-0 text-[13px] font-bold leading-snug text-bp-text">
                          {logist.name}
                        </p>
                        <p className="m-0 flex items-center gap-1 whitespace-nowrap text-xs text-bp-muted tabular-nums">
                          <Phone className="size-3" />
                          {formatPhone(logist.phone_number)}
                        </p>
                      </div>
                      {logist.regions?.length > 0 && (
                        <span className={cx("inline-flex h-5 shrink-0 items-center self-start whitespace-nowrap rounded-full px-2 text-xs font-semibold", TONE_SOFT.teal)}>
                          {t("regionCount", { count: logist.regions.length })}
                        </span>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Viloyatlar tanlash */}
          <div className={cx(INNER, "gap-3")}>
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <h2 className="m-0 flex items-center gap-2 text-sm font-bold text-bp-text">
                <MapPin className="size-4" />
                {t("regionsHeader")} ({regions.length})
              </h2>

              {selectedLogist && (
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={selectAllRegions}
                    className={cx("bp-focus inline-flex h-7 cursor-pointer items-center gap-1 rounded-bp-seg px-2.5 text-xs font-semibold transition hover:brightness-95 max-md:h-10 max-md:px-3", TONE_SOFT.teal)}
                  >
                    <CheckCheck className="size-[13px]" />
                    {t("selectAll")}
                  </button>
                  <button
                    onClick={deselectAllRegions}
                    className="bp-focus inline-flex h-7 cursor-pointer items-center rounded-bp-seg bg-bp-sub px-2.5 text-xs font-semibold text-bp-muted transition-colors hover:text-bp-text max-md:h-10 max-md:px-3"
                  >
                    {t("clear")}
                  </button>
                </div>
              )}
            </div>

            {!selectedLogist ? (
              <div className="py-12 text-center">
                <HeadphonesIcon className="mx-auto mb-2.5 size-14 text-bp-faint" />
                <p className="text-bp-muted">
                  {t("selectLogistFirst")}
                </p>
              </div>
            ) : (
              <>
                <div className="grid max-h-[500px] grid-cols-1 gap-2 overflow-y-auto pr-1 md:grid-cols-2">
                  {regions.map((region: any) => {
                    const isSelected = selectedRegions.has(region.id);
                    const hasOtherLogist =
                      region.logist_id &&
                      region.logist_id !== selectedLogist;

                    return (
                      <div
                        key={region.id}
                        onClick={() => toggleRegion(region.id)}
                        className={`cursor-pointer rounded-bp-in border-2 px-3 py-2.5 transition-colors max-md:flex max-md:min-h-[52px] max-md:flex-col max-md:justify-center max-md:py-2 ${
                          isSelected
                            ? PICK_ON
                            : PICK_OFF
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
                          <div className="flex min-w-0 items-center gap-2">
                            <div
                              className={`flex size-[18px] shrink-0 items-center justify-center rounded-md border-2 transition-colors ${
                                isSelected
                                  ? "border-teal-600 bg-teal-600 dark:border-teal-300 dark:bg-teal-300"
                                  : "border-bp-line bg-bp-card"
                              }`}
                            >
                              {isSelected && (
                                <Check className="size-3 text-white dark:text-slate-900" />
                              )}
                            </div>
                            <span className="text-[13px] font-semibold leading-tight text-bp-text">
                              {region.name}
                            </span>
                          </div>

                          {region.logist && (
                            <div className="ml-auto flex items-center gap-1">
                              <span
                                className={`inline-flex h-[22px] items-center whitespace-nowrap rounded-full px-2 text-xs font-semibold ${
                                  hasOtherLogist
                                    ? "bg-bp-warn-soft text-bp-warn"
                                    : TONE_SOFT.teal
                                }`}
                              >
                                {region.logist.name}
                              </span>
                              {/* Avval `!selectedLogist` sharti bor edi, ro'yxat
                                  esa faqat logist tanlanganda chiqadi — tugma
                                  hech qachon ko'rinmasdi (o'lik kod). */}
                              <button
                                type="button"
                                aria-label={t("removeLogist")}
                                title={t("removeLogist")}
                                disabled={assignLogist.isPending}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleRemoveLogist(region.id);
                                }}
                                className="bp-focus flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full bg-bp-bad-soft text-bp-danger transition hover:brightness-95 disabled:cursor-not-allowed disabled:bg-bp-dis-bg disabled:text-bp-dis-fg max-md:size-8"
                              >
                                <X className="size-3 max-md:size-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {hasChanges && (
                  <div className="sticky bottom-0 border-t border-bp-border bg-bp-card-2 pt-3">
                    <Button
                      variant="primary"
                      onClick={handleSave}
                      disabled={isSaving}
                      className="h-11! w-full max-md:h-12! max-md:text-[15px] max-md:[&_svg]:size-[18px]"
                    >
                      {isSaving ? (
                        <>
                          <Loader2 className="animate-spin" />
                          {t("saving")}
                        </>
                      ) : (
                        <>
                          <Check />
                          {t("save")} ({selectedRegions.size} {t("regionsHeader").toLowerCase()})
                        </>
                      )}
                    </Button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default memo(LogistAssignment);
