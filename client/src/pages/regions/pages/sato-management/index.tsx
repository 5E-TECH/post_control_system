import { memo, useState, useEffect } from "react";
import { useSelector } from "react-redux";
import { Navigate } from "react-router-dom";
import type { RootState } from "../../../../app/store";
import { buildAdminPath } from "../../../../shared/const";
import {
  Button,
  Table,
  Modal,
  Input,
  Tabs,
  Alert,
  Statistic,
  message,
  Tooltip
} from "antd";
import {
  CheckCircle,
  AlertTriangle,
  Copy,
  Search,
  RefreshCw,
  Download,
  Edit3,
  Zap,
  Pencil,
  Plus,
  Merge,
  Check,
  X,
  ChevronRight,
  ChevronLeft,
  Clipboard,
  Hash,
  AlertCircle,
} from "../../../../shared/ui/icons";
import { Button as BpButton, Pill, cx } from "../../../../shared/ui/bp";
import {
  DragDropContext,
  Droppable,
  Draggable,
  type DropResult,
} from "@hello-pangea/dnd";
import { useRegion } from "../../../../shared/api/hooks/useRegion/useRegion";
import { useDistrict } from "../../../../shared/api/hooks/useDistrict";
import { shortRegionName } from "../../lib/regionNames";

interface MatchedItem {
  dbId: string;
  dbName: string;
  satoCode: string;
  satoName: string;
}

interface UnmatchedItem {
  dbId: string;
  dbName: string;
  regionName?: string;
}

interface DuplicateItem {
  name: string;
  entries: { id: string; regionName?: string }[];
}

interface MissingSatoItem {
  satoCode: string;
  satoName: string;
  regionName?: string;
}

interface MatchResult {
  matched: MatchedItem[];
  unmatched: UnmatchedItem[];
  duplicates: DuplicateItem[];
  missingSatoEntries: MissingSatoItem[];
  stats: {
    totalDb: number;
    totalSato: number;
    matchedCount: number;
    unmatchedCount: number;
    duplicatesCount: number;
    missingCount: number;
  };
}

interface DistrictType {
  id: string;
  name: string;
  region_id: string;
}

interface RegionType {
  id: string;
  name: string;
  assignedDistricts: DistrictType[];
}

/* ------------------------------------------------------------------ «Okean» klasslari */

/** Jadval bo'limi (Mos kelganlar, Mos kelmadi, ...): ichki blok, telefonda oq karta. */
const SECTION =
  "overflow-hidden rounded-bp-in border border-bp-border bg-bp-card-2 max-md:rounded-bp-card max-md:bg-bp-card max-md:shadow-bp-card";
const SECTION_TITLE =
  "m-0 flex items-center gap-1.5 border-b border-bp-border px-3 py-2.5 text-[13px] font-bold max-md:px-3.5 max-md:py-3 max-md:text-sm";
/** SATO kod / ID yorlig'i (monospace). */
const MONO_PILL =
  "inline-flex h-[22px] items-center whitespace-nowrap rounded-bp-pill px-[7px] font-mono text-xs font-semibold";
/** Jadvaldagi kichik ikonka tugma (nomni tahrirlash, nusxalash). */
const CELL_ICON_BTN =
  "bp-focus flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-bp-seg border-0 bg-transparent p-0 text-bp-faint transition-colors hover:bg-bp-brand-soft hover:text-bp-brand-ink";
/** Telefon kartasidagi ikonka tugma (bosish maydoni 40). */
const ROW_ICON_BTN =
  "bp-focus flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-bp-ctl border-0 bg-transparent p-0 text-bp-faint transition-colors hover:bg-bp-brand-soft hover:text-bp-brand-ink";

/**
 * antd jadvali (kompyuter/planshet). index.css dagi `max-width: 900px`
 * qoidasi jadvalni kartaga aylantiradi — 768–900 px oralig'ida jadval
 * ko'rinishini `!` bilan qaytaramiz. Sahifalash: o'ngda, 32 px tugmalar.
 */
const ANT_TABLE = cx(
  "max-md:hidden! [&_.ant-table]:bg-transparent!",
  "[&_th]:table-cell! [&_td]:table-cell! [&_tr]:border-b-0!",
  "[&_.ant-table-thead>tr>th]:h-9 [&_.ant-table-thead>tr>th]:bg-bp-head! [&_.ant-table-thead>tr>th]:text-xs! [&_.ant-table-thead>tr>th]:font-semibold! [&_.ant-table-thead>tr>th]:uppercase [&_.ant-table-thead>tr>th]:tracking-[0.02em] [&_.ant-table-thead>tr>th]:whitespace-nowrap [&_.ant-table-thead>tr>th]:text-bp-head-ink! [&_.ant-table-thead>tr>th]:before:hidden!",
  "[&_.ant-table-tbody>tr>td]:text-[13px]!",
  "[&_.ant-table-pagination]:m-0! [&_.ant-table-pagination]:gap-1 [&_.ant-table-pagination]:px-3 [&_.ant-table-pagination]:py-2.5",
  "[&_.ant-pagination-item]:m-0! [&_.ant-pagination-item]:h-8! [&_.ant-pagination-item]:min-w-8! [&_.ant-pagination-item]:rounded-bp-seg! [&_.ant-pagination-item]:border-bp-line! [&_.ant-pagination-item]:bg-bp-card! [&_.ant-pagination-item]:leading-[30px]! [&_.ant-pagination-item]:font-semibold! [&_.ant-pagination-item_a]:text-bp-text!",
  "[&_.ant-pagination-item-active]:border-bp-primary! [&_.ant-pagination-item-active]:bg-bp-primary! [&_.ant-pagination-item-active_a]:text-white!",
  "[&_.ant-pagination-prev]:m-0! [&_.ant-pagination-next]:m-0! [&_.ant-pagination-prev]:h-8! [&_.ant-pagination-next]:h-8! [&_.ant-pagination-prev]:min-w-8! [&_.ant-pagination-next]:min-w-8!",
  "[&_.ant-pagination-item-link]:h-8! [&_.ant-pagination-item-link]:w-8! [&_.ant-pagination-item-link]:rounded-bp-seg! [&_.ant-pagination-item-link]:border! [&_.ant-pagination-item-link]:border-solid! [&_.ant-pagination-item-link]:border-bp-line! [&_.ant-pagination-item-link]:bg-bp-card! [&_.ant-pagination-item-link]:text-bp-muted!",
);

/**
 * Telefon (< 768): o'sha ma'lumot kartalar ro'yxati bo'lib, sahifalash
 * «‹ 1 / 21 ›» ko'rinishida (44 px tugmalar).
 */
const PHONE_TABLE = cx(
  "md:hidden! [&_.ant-table]:bg-transparent!",
  "[&_td]:block! [&_td]:p-0! [&_td]:before:hidden! [&_tr]:border-b-0!",
  "[&_.ant-table-pagination]:m-0! [&_.ant-table-pagination]:flex! [&_.ant-table-pagination]:items-center! [&_.ant-table-pagination]:justify-between! [&_.ant-table-pagination]:p-3",
  "[&_.ant-pagination-simple-pager]:m-0! [&_.ant-pagination-simple-pager]:h-auto! [&_.ant-pagination-simple-pager]:flex! [&_.ant-pagination-simple-pager]:items-center! [&_.ant-pagination-simple-pager]:gap-1 [&_.ant-pagination-simple-pager]:text-[15px]! [&_.ant-pagination-simple-pager]:font-bold! [&_.ant-pagination-simple-pager]:tabular-nums [&_.ant-pagination-simple-pager]:text-bp-text!",
  "[&_.ant-pagination-prev]:m-0! [&_.ant-pagination-next]:m-0! [&_.ant-pagination-prev]:size-11! [&_.ant-pagination-next]:size-11!",
  "[&_.ant-pagination-item-link]:size-11! [&_.ant-pagination-item-link]:rounded-bp-ctl! [&_.ant-pagination-item-link]:border! [&_.ant-pagination-item-link]:border-solid! [&_.ant-pagination-item-link]:border-bp-line! [&_.ant-pagination-item-link]:bg-bp-card! [&_.ant-pagination-item-link]:text-bp-text!",
);

/** «Tumanlar / Viloyatlar» tablari: 40 px (telefonda 44), oraliq 20. */
const TABS = cx(
  "[&_.ant-tabs-nav]:mb-3.5! [&_.ant-tabs-nav]:before:border-bp-border!",
  "[&_.ant-tabs-tab]:h-10 [&_.ant-tabs-tab]:py-0! [&_.ant-tabs-tab]:text-bp-muted! max-md:[&_.ant-tabs-tab]:h-11",
  "[&_.ant-tabs-tab+.ant-tabs-tab]:ms-5!",
);

/** Statistik kichik karta. */
const STAT_BOX =
  "min-w-0 rounded-bp-in border border-bp-border bg-bp-card-2 px-3 py-2.5 max-md:p-2.5 [&_.ant-statistic-title]:mb-1! [&_.ant-statistic-title]:truncate [&_.ant-statistic-content]:tabular-nums [&_.ant-statistic-content]:leading-tight";
/** Asosiy amallar («Avtomatik SATO», «Yangilash»). */
const ACT_BTN =
  "h-[34px]! rounded-bp-ctl! px-3! text-[13px]! font-semibold! max-md:h-11! max-md:w-full max-md:text-[15px]!";
/** Tumanlar paneli — viloyat sarlavhasidagi kvadrat tugmalar. */
const PANEL_BTN =
  "bp-focus flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md border border-bp-line bg-bp-card p-0 text-bp-text transition-colors hover:border-bp-line-hover hover:bg-bp-strip max-md:size-9";

/* Oynalar: sarlavha belgisi va maydonlar (CardsManager'dagidek). */
const DLG_TITLE = "flex items-center gap-3 text-lg font-bold text-bp-text";
const DLG_TILE =
  "flex size-[38px] shrink-0 items-center justify-center rounded-[10px] bg-bp-brand-soft text-bp-brand-ink";
const DLG_LABEL = "mb-1.5 block text-[13px] font-semibold text-bp-text";
const DLG_INPUT =
  "h-12 w-full rounded-bp-ctl border border-bp-line bg-bp-card px-3.5 text-base text-bp-text outline-none transition placeholder:text-bp-faint hover:border-bp-line-hover focus:border-bp-focus focus:shadow-bp-ring md:h-11 md:text-sm";

const SatoManagement = () => {
  // User role tekshirish
  const { role } = useSelector((state: RootState) => state.roleSlice);
  const isSuperadmin = role === "superadmin";

  // Faqat superadmin kirishi mumkin
  if (!isSuperadmin) {
    return <Navigate to={buildAdminPath("regions")} replace />;
  }

  const [activeTab, setActiveTab] = useState("districts");
  const [searchText, setSearchText] = useState("");
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<{
    id: string;
    name: string;
    type: "region" | "district";
  } | null>(null);
  const [newSatoCode, setNewSatoCode] = useState("");

  // Side panel state
  const [sidePanelOpen, setSidePanelOpen] = useState(true);

  // Region hooks
  const {
    getRegions,
    getSatoMatchPreview: getRegionSatoMatch,
    applySatoCodes: applyRegionSatoCodes,
    updateRegionSatoCode,
    updateRegionName,
  } = useRegion();

  // Name edit state
  const [nameModalOpen, setNameModalOpen] = useState(false);
  const [editingNameItem, setEditingNameItem] = useState<{
    id: string;
    name: string;
    type: "region" | "district";
  } | null>(null);
  const [newName, setNewName] = useState("");

  // District hooks
  const {
    getSatoMatchPreview: getDistrictSatoMatch,
    applySatoCodes: applyDistrictSatoCodes,
    updateDistrictSatoCode,
    updateDistrictName,
    updateDistrict,
    createDistrict,
    mergeDistricts,
  } = useDistrict();

  const { data: regionsData, refetch: refetchRegions, isLoading: regionsLoading } = getRegions();
  const {
    data: regionMatchData,
    isLoading: regionMatchLoading,
    refetch: refetchRegionMatch,
  } = getRegionSatoMatch();
  const {
    data: districtMatchData,
    isLoading: districtMatchLoading,
    refetch: refetchDistrictMatch,
  } = getDistrictSatoMatch();

  const regionMatch: MatchResult | null = regionMatchData?.data || null;
  const districtMatch: MatchResult | null = districtMatchData?.data || null;

  // Districts panel state
  const [regions, setRegions] = useState<RegionType[]>([]);
  const [openRegionId, setOpenRegionId] = useState<string | null>(null);
  const [newDistrict, setNewDistict] = useState<string>("");
  const [editRegionId, setEditRegionId] = useState<string | null>(null);
  const [editDistrictId, setEditDistrictId] = useState<string | null>(null);
  const [editDistrictName, setEditDistrictName] = useState<string>("");
  const [highlightedDistrict, setHighlightedDistrict] = useState<string | null>(null);
  const [editingRegionNameId, setEditingRegionNameId] = useState<string | null>(null);
  const [editingRegionName, setEditingRegionName] = useState<string>("");
  const [mergeMode, setMergeMode] = useState(false);
  const [selectedForMerge, setSelectedForMerge] = useState<
    { id: string; name: string; regionId: string }[]
  >([]);
  const [mergeTargetId, setMergeTargetId] = useState<string | null>(null);
  const [mergeModalOpen, setMergeModalOpen] = useState(false);

  useEffect(() => {
    if (regionsData?.data) {
      setRegions(regionsData.data);
    }
  }, [regionsData]);

  const handleApplyRegionSato = () => {
    applyRegionSatoCodes.mutate(undefined, {
      onSuccess: (res) => {
        message.success(res?.message || "Viloyatlarga SATO kodlari qo'shildi");
        refetchRegionMatch();
        refetchRegions();
      },
      onError: () => {
        message.error("Xatolik yuz berdi");
      },
    });
  };

  const handleApplyDistrictSato = () => {
    applyDistrictSatoCodes.mutate(undefined, {
      onSuccess: (res) => {
        message.success(res?.message || "Tumanlarga SATO kodlari qo'shildi");
        refetchDistrictMatch();
        refetchRegions();
      },
      onError: () => {
        message.error("Xatolik yuz berdi");
      },
    });
  };

  const handleEditSatoCode = (
    id: string,
    name: string,
    type: "region" | "district"
  ) => {
    setEditingItem({ id, name, type });
    setNewSatoCode("");
    setEditModalOpen(true);
  };

  const handleSaveSatoCode = () => {
    if (!editingItem || !newSatoCode) return;

    const mutation =
      editingItem.type === "region"
        ? updateRegionSatoCode
        : updateDistrictSatoCode;

    mutation.mutate(
      { id: editingItem.id, sato_code: newSatoCode },
      {
        onSuccess: () => {
          message.success("SATO code yangilandi");
          setEditModalOpen(false);
          setEditingItem(null);
          setNewSatoCode("");
          if (editingItem.type === "region") {
            refetchRegionMatch();
          } else {
            refetchDistrictMatch();
          }
          refetchRegions();
        },
        onError: (err: any) => {
          message.error(
            err?.response?.data?.message || "Xatolik yuz berdi"
          );
        },
      }
    );
  };

  // Name editing handlers
  const handleEditName = (
    id: string,
    name: string,
    type: "region" | "district"
  ) => {
    setEditingNameItem({ id, name, type });
    setNewName(name);
    setNameModalOpen(true);
  };

  const handleSaveName = () => {
    if (!editingNameItem || !newName.trim()) return;

    const mutation =
      editingNameItem.type === "region"
        ? updateRegionName
        : updateDistrictName;

    const payload = editingNameItem.type === "region"
      ? { id: editingNameItem.id, name: newName }
      : { id: editingNameItem.id, data: { name: newName } };

    mutation.mutate(payload as any, {
      onSuccess: () => {
        message.success("Nom yangilandi");
        setNameModalOpen(false);
        setEditingNameItem(null);
        setNewName("");
        refetchRegionMatch();
        refetchDistrictMatch();
        refetchRegions();
      },
      onError: (err: any) => {
        message.error(err?.response?.data?.message || "Xatolik yuz berdi");
      },
    });
  };

  // District panel functions
  const handleAddDistrict = () => {
    const data = {
      region_id: openRegionId,
      name: newDistrict,
    };
    createDistrict.mutate(data, {
      onSuccess: (res) => {
        const newDistrictId = res?.data?.data?.id;
        setHighlightedDistrict(newDistrictId);
        setOpenRegionId(null);
        refetchRegions();
        refetchDistrictMatch();
        setTimeout(() => setHighlightedDistrict(null), 1000);
      },
    });
    setTimeout(() => {
      setOpenRegionId(null);
      setEditDistrictId(null);
      setNewDistict("");
    }, 5000);
  };

  const handleDragEnd = (result: DropResult) => {
    const { source, destination, draggableId } = result;
    if (!destination) return;
    if (destination.droppableId === source.droppableId) return;

    setRegions((prevRegions) => {
      const updated = [...prevRegions];
      const sourceRegion = updated.find((r) => r.id === source.droppableId);
      const destRegion = updated.find((r) => r.id === destination.droppableId);
      if (!sourceRegion || !destRegion) return prevRegions;

      const draggedDistrict = sourceRegion.assignedDistricts.find(
        (d) => d.id === draggableId
      );
      if (!draggedDistrict) return prevRegions;

      sourceRegion.assignedDistricts = sourceRegion.assignedDistricts.filter(
        (d) => d.id !== draggableId
      );

      destRegion.assignedDistricts.push({
        ...draggedDistrict,
        region_id: destRegion.id,
      });

      updateDistrict.mutate(
        { id: draggedDistrict.id, data: { assigned_region: destRegion.id } },
        {
          onSuccess: () => {
            setHighlightedDistrict(draggedDistrict.id);
            setTimeout(() => setHighlightedDistrict(null), 1000);
          },
          onError: (err) => console.error("Update error:", err),
        }
      );

      return updated;
    });
  };

  const handleDistrictSubmit = () => {
    const id = editDistrictId;
    const data = { name: editDistrictName };
    updateDistrictName.mutate(
      { id, data },
      {
        onSuccess: () => {
          refetchRegions();
          refetchDistrictMatch();
          setHighlightedDistrict(id);
          setTimeout(() => setHighlightedDistrict(null), 1000);
        },
      }
    );
    setEditDistrictId(null);
  };

  const handleRegionNameSubmit = (regionId: string) => {
    if (!editingRegionName.trim()) {
      message.error("Viloyat nomi bo'sh bo'lishi mumkin emas");
      return;
    }
    updateRegionName.mutate(
      { id: regionId, name: editingRegionName },
      {
        onSuccess: () => {
          message.success("Viloyat nomi yangilandi");
          refetchRegions();
          refetchRegionMatch();
          setEditingRegionNameId(null);
          setEditingRegionName("");
        },
        onError: () => {
          message.error("Xatolik yuz berdi");
        },
      }
    );
  };

  const toggleMergeSelection = (district: {
    id: string;
    name: string;
    regionId: string;
  }) => {
    setSelectedForMerge((prev) => {
      const exists = prev.find((d) => d.id === district.id);
      if (exists) {
        return prev.filter((d) => d.id !== district.id);
      }
      return [...prev, district];
    });
  };

  const handleMergeConfirm = () => {
    if (selectedForMerge.length < 2) {
      message.warning("Kamida 2 ta tuman tanlang");
      return;
    }
    setMergeModalOpen(true);
  };

  const executeMerge = () => {
    if (!mergeTargetId) {
      message.warning("Maqsadli tumanni tanlang");
      return;
    }

    const sourceIds = selectedForMerge
      .filter((d) => d.id !== mergeTargetId)
      .map((d) => d.id);

    mergeDistricts.mutate(
      {
        source_district_ids: sourceIds,
        target_district_id: mergeTargetId,
      },
      {
        onSuccess: (res) => {
          message.success(res?.message || "Tumanlar birlashtirildi");
          refetchRegions();
          refetchDistrictMatch();
          setMergeMode(false);
          setSelectedForMerge([]);
          setMergeTargetId(null);
          setMergeModalOpen(false);
        },
        onError: (err: any) => {
          message.error(
            err?.response?.data?.message || "Xatolik yuz berdi"
          );
        },
      }
    );
  };

  const cancelMergeMode = () => {
    setMergeMode(false);
    setSelectedForMerge([]);
    setMergeTargetId(null);
  };

  // Filter function
  const filterData = <T extends { dbName?: string; name?: string; satoName?: string }>(
    data: T[] | undefined
  ): T[] => {
    if (!data) return [];
    if (!searchText) return data;
    const search = searchText.toLowerCase();
    return data.filter(
      (item) =>
        item.dbName?.toLowerCase().includes(search) ||
        item.name?.toLowerCase().includes(search) ||
        item.satoName?.toLowerCase().includes(search)
    );
  };

  const renderStats = (stats: MatchResult["stats"] | undefined) => {
    if (!stats) return null;
    return (
      <div className="grid grid-cols-3 gap-2">
        <div className={STAT_BOX}>
          <Statistic
            title={<span className="text-xs text-bp-muted">Jami (DB)</span>}
            value={stats.totalDb}
            valueStyle={{ color: "var(--bp-info)", fontSize: 18, fontWeight: 700 }}
          />
        </div>
        <div className={STAT_BOX}>
          <Statistic
            title={<span className="text-xs text-bp-muted">Jami (SATO)</span>}
            value={stats.totalSato}
            valueStyle={{ color: "var(--bp-info)", fontSize: 18, fontWeight: 700 }}
          />
        </div>
        <div className={STAT_BOX}>
          <Statistic
            title={<span className="text-xs text-bp-muted">Mos keldi</span>}
            value={stats.matchedCount}
            valueStyle={{ color: "var(--bp-ok)", fontSize: 18, fontWeight: 700 }}
            prefix={<CheckCircle size={14} />}
          />
        </div>
        <div className={STAT_BOX}>
          <Statistic
            title={<span className="text-xs text-bp-muted">Mos kelmadi</span>}
            value={stats.unmatchedCount}
            valueStyle={{ color: "var(--bp-warn)", fontSize: 18, fontWeight: 700 }}
            prefix={<AlertTriangle size={14} />}
          />
        </div>
        <div className={STAT_BOX}>
          <Statistic
            title={<span className="text-xs text-bp-muted">Dublikatlar</span>}
            value={stats.duplicatesCount}
            valueStyle={{ color: "var(--bp-bad)", fontSize: 18, fontWeight: 700 }}
            prefix={<Copy size={14} />}
          />
        </div>
        <div className={STAT_BOX}>
          <Statistic
            title={<span className="text-xs text-bp-muted">DB da yo'q</span>}
            value={stats.missingCount}
            valueStyle={{ color: "var(--bp-brand-ink)", fontSize: 18, fontWeight: 700 }}
          />
        </div>
      </div>
    );
  };

  const getMatchedColumns = (type: "region" | "district") => [
    {
      title: "DB nomi",
      dataIndex: "dbName",
      key: "dbName",
      render: (text: string, record: MatchedItem) => (
        <div className="flex items-center gap-1.5">
          <span className="font-semibold text-bp-text">{text}</span>
          <button
            type="button"
            onClick={() => handleEditName(record.dbId, text.split(" (")[0], type)}
            className={CELL_ICON_BTN}
          >
            <Edit3 size={12} />
          </button>
        </div>
      ),
    },
    {
      title: "SATO nomi",
      dataIndex: "satoName",
      key: "satoName",
      render: (text: string) => (
        <span className="text-bp-muted">{text}</span>
      ),
    },
    {
      title: "SATO kod",
      dataIndex: "satoCode",
      key: "satoCode",
      render: (text: string) => (
        <span className={cx(MONO_PILL, "bg-bp-ok-soft text-bp-ok")}>
          {text}
        </span>
      ),
    },
    {
      title: "Holat",
      dataIndex: "satoName",
      key: "status",
      width: 100,
      render: (satoName: string) =>
        satoName === "(allaqachon mavjud)" ? (
          <Pill tone="blue">Mavjud</Pill>
        ) : (
          <Pill tone="orange">Qo'shiladi</Pill>
        ),
    },
  ];

  const unmatchedColumns = (type: "region" | "district") => [
    {
      title: "Nomi",
      dataIndex: "dbName",
      key: "dbName",
      render: (text: string) => <span className="font-semibold text-bp-text">{text}</span>,
    },
    ...(type === "district"
      ? [
          {
            title: "Viloyat",
            dataIndex: "regionName",
            key: "regionName",
            className: "text-bp-muted",
          },
        ]
      : []),
    {
      title: "Amal",
      key: "action",
      width: 130,
      render: (_: any, record: UnmatchedItem) => (
        <BpButton
          variant="soft"
          size="sm"
          onClick={() => handleEditSatoCode(record.dbId, record.dbName, type)}
        >
          <Edit3 size={12} />
          SATO
        </BpButton>
      ),
    },
  ];

  const duplicateColumns = [
    {
      title: "Nomi",
      dataIndex: "name",
      key: "name",
      render: (text: string) => (
        <span className="font-semibold text-bp-bad">{text}</span>
      ),
    },
    {
      title: "Soni",
      dataIndex: "entries",
      key: "count",
      width: 80,
      render: (entries: { id: string }[]) => (
        <Pill tone="red">{entries.length} ta</Pill>
      ),
    },
    {
      title: "ID lar",
      dataIndex: "entries",
      key: "ids",
      render: (entries: { id: string }[]) => (
        <div className="flex flex-wrap gap-1">
          {entries.map((e, i) => (
            <Tooltip key={i} title={e.id}>
              <span className={cx(MONO_PILL, "bg-bp-sub text-bp-muted")}>{e.id.slice(0, 6)}...</span>
            </Tooltip>
          ))}
        </div>
      ),
    },
  ];

  // Copy tugmasi uchun handler
  const handleCopyName = (name: string) => {
    navigator.clipboard.writeText(name).then(() => {
      message.success(`"${name}" nusxalandi`);
    }).catch(() => {
      message.error("Nusxalashda xatolik");
    });
  };

  const missingColumns = (type: "region" | "district") => [
    {
      title: "SATO nomi",
      dataIndex: "satoName",
      key: "satoName",
      render: (text: string) => (
        <div className="flex items-center gap-1.5">
          <span className="font-semibold text-bp-text">{text}</span>
          <Tooltip title="Nusxalash">
            <button
              type="button"
              onClick={() => handleCopyName(text)}
              className={CELL_ICON_BTN}
            >
              <Clipboard size={12} />
            </button>
          </Tooltip>
        </div>
      ),
    },
    ...(type === "district"
      ? [
          {
            title: "Viloyat",
            dataIndex: "regionName",
            key: "regionName",
            className: "text-bp-muted",
          },
        ]
      : []),
    {
      title: "SATO kod",
      dataIndex: "satoCode",
      key: "satoCode",
      width: 100,
      render: (text: string) => (
        <span className={cx(MONO_PILL, "bg-bp-brand-soft text-bp-brand-ink")}>
          {text}
        </span>
      ),
    },
  ];

  const renderContent = (
    match: MatchResult | null,
    isLoading: boolean,
    type: "region" | "district",
    onApply: () => void,
    applyLoading: boolean
  ) => {
    if (isLoading) {
      return (
        <div className="flex h-64 items-center justify-center gap-2 text-sm text-bp-muted">
          <RefreshCw className="size-4 animate-spin" />
          Yuklanmoqda...
        </div>
      );
    }

    if (!match) {
      return (
        <Alert
          type="info"
          message="Ma'lumot topilmadi"
          description="SATO matching ma'lumotlari yuklanmadi"
        />
      );
    }

    const hasNewMatches = match.matched.some(
      (m) => m.satoName !== "(allaqachon mavjud)"
    );

    return (
      <div className="flex flex-col gap-3.5">
        {renderStats(match.stats)}

        {/* Action buttons */}
        <div className="flex flex-wrap gap-2 max-md:flex-col">
          <Button
            type="primary"
            size="small"
            icon={<Zap size={14} />}
            onClick={onApply}
            loading={applyLoading}
            disabled={!hasNewMatches}
            className={ACT_BTN}
          >
            Avtomatik SATO ({match.matched.filter((m) => m.satoName !== "(allaqachon mavjud)").length})
          </Button>
          <Button
            size="small"
            icon={<RefreshCw size={14} />}
            onClick={() =>
              type === "region" ? refetchRegionMatch() : refetchDistrictMatch()
            }
            className={ACT_BTN}
          >
            Yangilash
          </Button>
        </div>

        {/* Matched table */}
        {match.matched.length > 0 && (
          <section className={SECTION}>
            <h3 className={cx(SECTION_TITLE, "text-bp-ok")}>
              <CheckCircle size={14} />
              Mos kelganlar ({match.matched.length})
            </h3>
            <Table
              dataSource={filterData(match.matched)}
              columns={getMatchedColumns(type)}
              rowKey="dbId"
              size="small"
              pagination={{ pageSize: 8, size: "small" }}
              scroll={{ x: true }}
              className={ANT_TABLE}
            />
            {/* Telefon: kartalar */}
            <Table
              dataSource={filterData(match.matched)}
              rowKey="dbId"
              showHeader={false}
              pagination={{ pageSize: 8, simple: { readOnly: true } }}
              className={PHONE_TABLE}
              columns={[
                {
                  key: "card",
                  render: (_: unknown, record: MatchedItem) => (
                    <div className="flex items-center gap-2.5 py-2.5 pl-3.5 pr-1.5">
                      <div className="flex min-w-0 flex-1 flex-col gap-1">
                        <span className="text-sm font-semibold text-bp-text">
                          {record.dbName}
                        </span>
                        <span className="flex flex-wrap items-center gap-1.5 text-xs text-bp-muted">
                          {record.satoName}
                          <span className={cx(MONO_PILL, "bg-bp-ok-soft text-bp-ok")}>
                            {record.satoCode}
                          </span>
                        </span>
                      </div>
                      {record.satoName === "(allaqachon mavjud)" ? (
                        <Pill tone="blue">Mavjud</Pill>
                      ) : (
                        <Pill tone="orange">Qo'shiladi</Pill>
                      )}
                      <button
                        type="button"
                        onClick={() => handleEditName(record.dbId, record.dbName.split(" (")[0], type)}
                        className={ROW_ICON_BTN}
                      >
                        <Edit3 size={15} />
                      </button>
                    </div>
                  ),
                },
              ]}
            />
          </section>
        )}

        {/* Unmatched table */}
        {match.unmatched.length > 0 && (
          <section className={SECTION}>
            <h3 className={cx(SECTION_TITLE, "text-bp-warn")}>
              <AlertTriangle size={14} />
              Mos kelmadi ({match.unmatched.length})
            </h3>
            <Table
              dataSource={filterData(match.unmatched)}
              columns={unmatchedColumns(type)}
              rowKey="dbId"
              size="small"
              pagination={{ pageSize: 8, size: "small" }}
              scroll={{ x: true }}
              className={ANT_TABLE}
            />
            {/* Telefon: kartalar */}
            <Table
              dataSource={filterData(match.unmatched)}
              rowKey="dbId"
              showHeader={false}
              pagination={{ pageSize: 8, simple: { readOnly: true } }}
              className={PHONE_TABLE}
              columns={[
                {
                  key: "card",
                  render: (_: unknown, record: UnmatchedItem) => (
                    <div className="flex items-center gap-2.5 px-3.5 py-2.5">
                      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="text-sm font-semibold text-bp-text">
                          {record.dbName}
                        </span>
                        {type === "district" && (
                          <span className="text-xs text-bp-muted">
                            {record.regionName}
                          </span>
                        )}
                      </div>
                      <BpButton
                        variant="soft"
                        onClick={() => handleEditSatoCode(record.dbId, record.dbName, type)}
                      >
                        <Edit3 size={14} />
                        SATO
                      </BpButton>
                    </div>
                  ),
                },
              ]}
            />
          </section>
        )}

        {/* Duplicates table */}
        {match.duplicates.length > 0 && (
          <section className={SECTION}>
            <h3 className={cx(SECTION_TITLE, "text-bp-bad")}>
              <Copy size={14} />
              Dublikatlar ({match.duplicates.length})
            </h3>
            <Table
              dataSource={match.duplicates}
              columns={duplicateColumns}
              rowKey="name"
              size="small"
              pagination={{ pageSize: 8, size: "small" }}
              scroll={{ x: true }}
              className={ANT_TABLE}
            />
            {/* Telefon: kartalar */}
            <Table
              dataSource={match.duplicates}
              rowKey="name"
              showHeader={false}
              pagination={{ pageSize: 8, simple: { readOnly: true } }}
              className={PHONE_TABLE}
              columns={[
                {
                  key: "card",
                  render: (_: unknown, record: DuplicateItem) => (
                    <div className="flex flex-wrap items-center gap-2.5 px-3.5 py-2.5">
                      <span className="min-w-0 flex-1 text-sm font-semibold text-bp-bad">
                        {record.name}
                      </span>
                      <Pill tone="red">{record.entries.length} ta</Pill>
                      <div className="flex basis-full flex-wrap gap-1.5">
                        {record.entries.map((e, i) => (
                          <Tooltip key={i} title={e.id}>
                            <span className={cx(MONO_PILL, "bg-bp-sub text-bp-muted")}>
                              {e.id.slice(0, 6)}...
                            </span>
                          </Tooltip>
                        ))}
                      </div>
                    </div>
                  ),
                },
              ]}
            />
          </section>
        )}

        {/* Missing in DB */}
        {match.missingSatoEntries.length > 0 && (
          <section className={SECTION}>
            <h3 className={cx(SECTION_TITLE, "text-bp-brand-ink")}>
              <Download size={14} />
              SATO da bor, DB da yo'q ({match.missingSatoEntries.length})
            </h3>
            <Table
              dataSource={match.missingSatoEntries}
              columns={missingColumns(type)}
              rowKey="satoCode"
              size="small"
              pagination={{ pageSize: 8, size: "small" }}
              scroll={{ x: true }}
              className={ANT_TABLE}
            />
            {/* Telefon: kartalar */}
            <Table
              dataSource={match.missingSatoEntries}
              rowKey="satoCode"
              showHeader={false}
              pagination={{ pageSize: 8, simple: { readOnly: true } }}
              className={PHONE_TABLE}
              columns={[
                {
                  key: "card",
                  render: (_: unknown, record: MissingSatoItem) => (
                    <div className="flex items-center gap-2.5 py-2.5 pl-3.5 pr-1.5">
                      <div className="flex min-w-0 flex-1 flex-col gap-1">
                        <span className="text-sm font-semibold text-bp-text">
                          {record.satoName}
                        </span>
                        <span className="flex flex-wrap items-center gap-1.5 text-xs text-bp-muted">
                          {type === "district" && record.regionName}
                          <span className={cx(MONO_PILL, "bg-bp-brand-soft text-bp-brand-ink")}>
                            {record.satoCode}
                          </span>
                        </span>
                      </div>
                      <Tooltip title="Nusxalash">
                        <button
                          type="button"
                          onClick={() => handleCopyName(record.satoName)}
                          className={ROW_ICON_BTN}
                        >
                          <Clipboard size={15} />
                        </button>
                      </Tooltip>
                    </div>
                  ),
                },
              ]}
            />
          </section>
        )}
      </div>
    );
  };

  const tabItems = [
    {
      key: "districts",
      label: (
        <span className="flex items-center gap-2 text-sm font-semibold">
          Tumanlar{" "}
          {districtMatch && (
            <Pill className="h-5! px-1.5! font-bold!" tone={districtMatch.stats.unmatchedCount > 0 ? "orange" : "green"}>
              {districtMatch.stats.matchedCount}/{districtMatch.stats.totalDb}
            </Pill>
          )}
        </span>
      ),
      children: renderContent(
        districtMatch,
        districtMatchLoading,
        "district",
        handleApplyDistrictSato,
        applyDistrictSatoCodes.isPending
      ),
    },
    {
      key: "regions",
      label: (
        <span className="flex items-center gap-2 text-sm font-semibold">
          Viloyatlar{" "}
          {regionMatch && (
            <Pill className="h-5! px-1.5! font-bold!" tone={regionMatch.stats.unmatchedCount > 0 ? "orange" : "green"}>
              {regionMatch.stats.matchedCount}/{regionMatch.stats.totalDb}
            </Pill>
          )}
        </span>
      ),
      children: renderContent(
        regionMatch,
        regionMatchLoading,
        "region",
        handleApplyRegionSato,
        applyRegionSatoCodes.isPending
      ),
    },
  ];

  // Districts side panel
  const renderDistrictsPanel = () => (
    <DragDropContext onDragEnd={handleDragEnd}>
      <div>
        {/* Merge toolbar */}
        <div className="sticky top-0 z-10 mb-1 flex flex-wrap items-center gap-2 bg-bp-strip pb-2">
          {!mergeMode ? (
            <BpButton
              size="sm"
              className="max-md:h-11! max-md:px-4!"
              onClick={() => setMergeMode(true)}
            >
              <Merge size={14} />
              Birlashtirish
            </BpButton>
          ) : (
            <>
              <span className="text-xs font-semibold text-bp-muted">
                {selectedForMerge.length} ta tanlangan
              </span>
              <BpButton
                variant="primary"
                size="sm"
                className="max-md:h-11! max-md:px-4!"
                onClick={handleMergeConfirm}
                disabled={selectedForMerge.length < 2}
              >
                <Check size={14} />
                OK
              </BpButton>
              <BpButton size="sm" className="max-md:h-11! max-md:px-4!" onClick={cancelMergeMode}>
                <X size={14} />
                Bekor
              </BpButton>
            </>
          )}
        </div>

        <div className="flex flex-col gap-2.5 md:max-xl:grid md:max-xl:grid-cols-2 md:max-xl:items-start">
          {regionsLoading ? (
            <div className="flex h-32 items-center justify-center text-bp-muted md:max-xl:col-span-2">
              <RefreshCw className="size-5 animate-spin" />
            </div>
          ) : (
            regions.map((region) => (
              <section
                key={region.id}
                className="rounded-bp-in border border-bp-border bg-bp-card"
              >
                  <div className="flex items-center justify-between gap-1.5 border-b border-bp-border px-2.5 py-2">
                    {editingRegionNameId === region.id ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          handleRegionNameSubmit(region.id);
                        }}
                        className="flex items-center gap-1"
                      >
                        <input
                          value={editingRegionName}
                          onChange={(e) => setEditingRegionName(e.target.value)}
                          className="h-7 w-28 rounded-bp-seg border border-bp-focus bg-bp-card px-2 text-xs text-bp-text shadow-bp-ring outline-none max-md:h-9 max-md:text-base"
                          autoFocus
                        />
                        <button
                          type="submit"
                          className="bp-primary bp-focus flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md border-0 p-0 max-md:size-9"
                        >
                          <Check size={12} />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingRegionNameId(null);
                            setEditingRegionName("");
                          }}
                          className={PANEL_BTN}
                        >
                          <X size={12} />
                        </button>
                      </form>
                    ) : (
                      <Tooltip title={region.name}>
                        <span
                          className={`text-[13px] font-semibold text-bp-text ${isSuperadmin ? 'cursor-pointer hover:text-bp-brand-ink' : ''}`}
                          onClick={() => {
                            // Faqat superadmin edit qila oladi
                            if (isSuperadmin) {
                              setEditingRegionNameId(region.id);
                              setEditingRegionName(region.name);
                            }
                          }}
                        >
                          {shortRegionName(region.name, 12)}
                        </span>
                      </Tooltip>
                    )}
                    {/* Faqat superadmin uchun boshqarish tugmalari */}
                    {isSuperadmin && (
                    <div className="flex gap-1">
                      <button
                        type="button"
                        className={PANEL_BTN}
                        onClick={() => setOpenRegionId(region.id)}
                      >
                        <Plus size={12} />
                      </button>
                      <button
                        type="button"
                        className={PANEL_BTN}
                        onClick={() =>
                          setEditRegionId(
                            editRegionId === region.id ? null : region.id
                          )
                        }
                      >
                        <Pencil size={12} />
                      </button>
                    </div>
                    )}
                  </div>
                <div className="px-2.5 py-2">
                <Droppable droppableId={region.id}>
                  {(provided) => (
                    <div
                      ref={provided.innerRef}
                      {...provided.droppableProps}
                      className="flex min-h-[30px] flex-wrap gap-1 max-md:gap-1.5"
                    >
                      {region.assignedDistricts.map((district, index) => {
                        const isSelectedForMerge = selectedForMerge.some(
                          (d) => d.id === district.id
                        );

                        return (
                          <Draggable
                            key={district.id}
                            draggableId={district.id}
                            index={index}
                            isDragDisabled={mergeMode}
                          >
                            {(dragProvided) => (
                              <div
                                ref={dragProvided.innerRef}
                                {...dragProvided.draggableProps}
                                {...dragProvided.dragHandleProps}
                                style={dragProvided.draggableProps.style}
                                onClick={() => {
                                  if (mergeMode) {
                                    toggleMergeSelection({
                                      id: district.id,
                                      name: district.name,
                                      regionId: region.id,
                                    });
                                  } else if (isSuperadmin && editDistrictId !== district.id) {
                                    // Tuman ustiga bosganda avtomatik edit modega o'tish (faqat superadmin)
                                    setEditDistrictId(district.id);
                                    setEditDistrictName(district.name);
                                  }
                                }}
                                className={`flex min-h-[22px] items-center rounded-md px-[7px] text-xs cursor-pointer select-none transition-colors max-md:min-h-8 max-md:px-2.5 max-md:text-[13px]
                                  ${
                                    mergeMode && isSelectedForMerge
                                      ? "bg-orange-700 text-white ring-2 ring-orange-200 dark:bg-orange-500/15 dark:text-orange-300 dark:ring-orange-300"
                                      : highlightedDistrict === district.id
                                      ? "bp-primary"
                                      : mergeMode
                                      ? "bg-bp-sub text-bp-text hover:bg-orange-100 dark:hover:bg-orange-500/15"
                                      : "bg-bp-brand-soft text-bp-brand-ink hover:bg-bp-brand-press"
                                  }`}
                              >
                                <div className="flex items-center gap-1">
                                  {editDistrictId === district.id ? (
                                    <form
                                      onSubmit={(e) => {
                                        e.preventDefault();
                                        handleDistrictSubmit();
                                      }}
                                    >
                                      <input
                                        value={editDistrictName}
                                        onChange={(e) =>
                                          setEditDistrictName(e.target.value)
                                        }
                                        type="text"
                                        className="w-20 bg-transparent text-xs outline-none max-md:text-base"
                                        onClick={(e) => e.stopPropagation()}
                                      />
                                    </form>
                                  ) : (
                                    <span
                                      onClick={(e) => {
                                        // Superadmin bo'lsa va editRegionId bo'lsa - edit modega o'tish
                                        if (!mergeMode && editRegionId && isSuperadmin) {
                                          e.stopPropagation();
                                          setEditDistrictId(district.id);
                                          setEditDistrictName(district.name);
                                        }
                                      }}
                                    >
                                      {district.name}
                                    </span>
                                  )}

                                  {/* Faqat superadmin uchun edit icon - delete olib tashlandi */}
                                  {editRegionId === region.id && !mergeMode && isSuperadmin && (
                                    <div className="flex gap-0.5 ml-1">
                                      <button
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setEditDistrictId(district.id);
                                          setEditDistrictName(district.name);
                                        }}
                                        className="flex cursor-pointer border-0 bg-transparent p-0 text-current opacity-70 hover:opacity-100"
                                      >
                                        <Pencil size={10} />
                                      </button>
                                    </div>
                                  )}
                                </div>
                              </div>
                            )}
                          </Draggable>
                        );
                      })}
                      {provided.placeholder}
                    </div>
                  )}
                </Droppable>
                </div>
              </section>
            ))
          )}
        </div>
      </div>
    </DragDropContext>
  );

  return (
    <div className="flex flex-col gap-3 xl:min-h-[calc(100vh-200px)] xl:flex-row xl:items-stretch xl:gap-0">
      {/* Left panel - SATO management */}
      <div className={`flex min-w-0 flex-1 flex-col gap-3.5 xl:pr-5 ${sidePanelOpen ? 'mr-0' : ''}`}>
        <div className="flex flex-col gap-1">
          <h1 className="m-0 text-lg font-bold leading-tight tracking-[-0.01em] text-bp-text">
            SATO kodlarini boshqarish
          </h1>
          <p className="m-0 text-[13px] leading-snug text-bp-muted">
            Viloyat va tumanlarning SATO kodlarini avtomatik yoki qo'lda qo'shish
          </p>
        </div>

        {/* Search */}
        <div>
          <Input
            prefix={<Search size={14} className="text-bp-faint" />}
            placeholder="Qidirish..."
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            className="h-10 max-w-[260px] max-md:h-12 max-md:max-w-none max-md:text-base!"
            allowClear
          />
        </div>

        <Tabs
          activeKey={activeTab}
          onChange={setActiveTab}
          items={tabItems}
          size="small"
          className={TABS}
        />
      </div>

      {/* Toggle button — kengda o'ng chetdagi tor tasma, undan kichikda to'liq enli qator */}
      <button
        onClick={() => setSidePanelOpen(!sidePanelOpen)}
        className="bp-focus flex h-11 w-full shrink-0 cursor-pointer items-center justify-center rounded-bp-in border border-bp-border bg-bp-sub text-bp-muted transition-colors hover:bg-bp-strip hover:text-bp-text xl:h-auto xl:w-6 xl:rounded-r-none"
      >
        {sidePanelOpen ? <ChevronRight size={16} className="max-xl:-rotate-90" /> : <ChevronLeft size={16} className="max-xl:-rotate-90" />}
      </button>

      {/* Right panel - Districts management */}
      {sidePanelOpen && (
        <div className="rounded-bp-in border border-bp-border bg-bp-strip xl:relative xl:w-[300px] xl:shrink-0 xl:rounded-l-none xl:border-l-0">
          <div className="flex flex-col gap-3 p-4 xl:absolute xl:inset-0 xl:px-4 xl:py-5">
          <h2 className="m-0 text-base font-bold text-bp-text">
            Tumanlarni boshqarish
          </h2>
          <div className="xl:min-h-0 xl:flex-1 xl:overflow-auto xl:pr-1">
            {renderDistrictsPanel()}
          </div>
          </div>
        </div>
      )}

      {/* Add district modal */}
      <Modal
        title={
          <div className={DLG_TITLE}>
            <span className={DLG_TILE}>
              <Plus size={18} />
            </span>
            <span>{`${regions.find((r) => r.id === openRegionId)?.name}`}</span>
          </div>
        }
        open={!!openRegionId}
        onCancel={() => setOpenRegionId(null)}
        onOk={() => handleAddDistrict()}
        okText="Qo'shish"
        cancelText="Bekor qilish"
        centered
      >
        <input
          value={newDistrict}
          onChange={(e) => setNewDistict(e.target.value)}
          type="text"
          placeholder="Tuman nomini kiriting"
          className={cx(DLG_INPUT, "my-2")}
        />
      </Modal>

      {/* Merge modal */}
      <Modal
        title={
          <div className={DLG_TITLE}>
            <span className={DLG_TILE}>
              <Merge size={18} />
            </span>
            <span>Tumanlarni birlashtirish</span>
          </div>
        }
        open={mergeModalOpen}
        onCancel={() => {
          setMergeModalOpen(false);
          setMergeTargetId(null);
        }}
        onOk={executeMerge}
        okText="Birlashtirish"
        cancelText="Bekor qilish"
        confirmLoading={mergeDistricts.isPending}
        centered
      >
        <div className="flex flex-col gap-3 py-2">
          <p className="m-0 text-sm leading-normal text-bp-muted">
            Tanlangan tumanlar:{" "}
            <strong className="text-bp-text">{selectedForMerge.map((d) => d.name).join(", ")}</strong>
          </p>
          <p className="m-0 text-[13px] font-semibold text-bp-text">
            Qaysi tumanga birlashtirmoqchisiz?
          </p>
          <div className="flex flex-wrap gap-2">
            {selectedForMerge.map((district) => (
              <button
                key={district.id}
                onClick={() => setMergeTargetId(district.id)}
                className={`bp-focus min-h-10 cursor-pointer rounded-bp-ctl border px-4 text-sm font-semibold transition-colors max-md:min-h-11 ${
                  mergeTargetId === district.id
                    ? "border-bp-focus bg-bp-brand-soft text-bp-brand-ink shadow-bp-ring"
                    : "border-bp-line bg-bp-card text-bp-text hover:border-bp-line-hover hover:bg-bp-strip"
                }`}
              >
                {district.name}
              </button>
            ))}
          </div>
          {mergeTargetId && (
            <p className="m-0 flex flex-wrap items-center gap-1 rounded-bp-in bg-bp-ok-soft px-3.5 py-2.5 text-sm text-bp-ok">
              <strong>
                {selectedForMerge.find((d) => d.id === mergeTargetId)?.name}
              </strong>{" "}
              tumani saqlanadi.
            </p>
          )}
        </div>
      </Modal>

      {/* SATO Edit Modal */}
      <Modal
        title={
          <div className={DLG_TITLE}>
            <span className={DLG_TILE}>
              <Hash size={18} />
            </span>
            <span>{`SATO kod qo'shish: ${editingItem?.name || ""}`}</span>
          </div>
        }
        width={480}
        open={editModalOpen}
        onCancel={() => {
          setEditModalOpen(false);
          setEditingItem(null);
          setNewSatoCode("");
        }}
        onOk={handleSaveSatoCode}
        okText="Saqlash"
        cancelText="Bekor qilish"
        okButtonProps={{
          disabled: !newSatoCode || !/^\d+$/.test(newSatoCode),
          loading:
            updateRegionSatoCode.isPending || updateDistrictSatoCode.isPending,
        }}
      >
        <div className="py-2">
          <label className={DLG_LABEL}>
            SATO kod (faqat raqamlar)
          </label>
          <Input
            value={newSatoCode}
            onChange={(e) => setNewSatoCode(e.target.value)}
            placeholder="Masalan: 1726201"
            className="h-11 font-mono! max-md:h-12"
            maxLength={10}
          />
          {newSatoCode && !/^\d+$/.test(newSatoCode) && (
            <p className="m-0 mt-1.5 flex items-center gap-1.5 text-xs text-bp-bad">
              <AlertCircle size={13} />
              Faqat raqamlar kiriting
            </p>
          )}
        </div>
      </Modal>

      {/* Name Edit Modal */}
      <Modal
        title={
          <div className={DLG_TITLE}>
            <span className={DLG_TILE}>
              <Pencil size={18} />
            </span>
            <span>{`Nomni o'zgartirish: ${editingNameItem?.name || ""}`}</span>
          </div>
        }
        width={480}
        open={nameModalOpen}
        onCancel={() => {
          setNameModalOpen(false);
          setEditingNameItem(null);
          setNewName("");
        }}
        onOk={handleSaveName}
        okText="Saqlash"
        cancelText="Bekor qilish"
        okButtonProps={{
          disabled: !newName.trim() || newName === editingNameItem?.name,
          loading: updateRegionName.isPending || updateDistrictName.isPending,
        }}
      >
        <div className="py-2">
          <label className={DLG_LABEL}>
            {editingNameItem?.type === "region" ? "Viloyat" : "Tuman"} nomi
          </label>
          <Input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Yangi nom kiriting"
            className="h-11 max-md:h-12"
          />
        </div>
      </Modal>
    </div>
  );
};

export default memo(SatoManagement);
