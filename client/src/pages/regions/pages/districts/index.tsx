import { memo, useEffect, useState } from "react";
import { Modal, message, Popconfirm, Tooltip } from "antd";
import {
  DragDropContext,
  Droppable,
  Draggable,
  type DropResult,
} from "@hello-pangea/dnd";
import { useRegion } from "../../../../shared/api/hooks/useRegion/useRegion";
import { useDistrict } from "../../../../shared/api/hooks/useDistrict";
import { Pencil, Plus, Merge, Trash2, Check, X } from "../../../../shared/ui/icons";
import { useSelector } from "react-redux";
import type { RootState } from "../../../../app/store";
import { Navigate } from "react-router-dom";
import { buildAdminPath } from "../../../../shared/const";
import { shortRegionName } from "../../lib/regionNames";
import { Button, FIELD, cx } from "../../../../shared/ui/bp";

/*
 * «Okean» (dizayn «BDistricts»): viloyat — ichki blok (`%IN%`), tumanlar —
 * och fonli chiplar; birlashtirishda tanlangan chip — to'q sariq.
 */
const ICON_BTN =
  "h-[30px]! w-[30px]! rounded-bp-seg! px-0! max-md:h-10! max-md:w-10!";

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

const Districts = () => {
  const user = useSelector((state: RootState) => state.roleSlice);
  const isSuperAdmin = user.role === "superadmin";

  // Faqat superadmin kirishi mumkin
  if (!isSuperAdmin) {
    return <Navigate to={buildAdminPath("regions")} replace />;
  }

  const { getRegions, updateRegionName } = useRegion();
  const {
    updateDistrict,
    createDistrict,
    updateDistrictName,
    mergeDistricts,
    deleteDistrict,
  } = useDistrict();
  const { data: apiResponse, refetch, isLoading } = getRegions();
  const [openRegionId, setOpenRegionId] = useState<string | null>(null);
  const [newDistrict, setNewDistict] = useState<string>("");
  const [editRegionId, setEditRegionId] = useState<string | null>(null);
  const [editDistrictId, setEditDistrictId] = useState<string | null>(null);
  const [editDistrictName, setEditDistrictName] = useState<string>("");
  const [highlightedDistrict, setHighlightedDistrict] = useState<string | null>(
    null
  );

  // Region name editing
  const [editingRegionNameId, setEditingRegionNameId] = useState<string | null>(
    null
  );
  const [editingRegionName, setEditingRegionName] = useState<string>("");

  // Merge state
  const [mergeMode, setMergeMode] = useState(false);
  const [selectedForMerge, setSelectedForMerge] = useState<
    { id: string; name: string; regionId: string }[]
  >([]);
  const [mergeTargetId, setMergeTargetId] = useState<string | null>(null);
  const [mergeModalOpen, setMergeModalOpen] = useState(false);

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
        refetch();

        setTimeout(() => setHighlightedDistrict(null), 1000);
      },
    });

    setTimeout(() => {
      setOpenRegionId(null);
      setEditDistrictId(null);
      setNewDistict("");
    }, 5000);
  };

  const [regions, setRegions] = useState<RegionType[]>([]);

  useEffect(() => {
    if (apiResponse?.data) {
      setRegions(apiResponse.data);
    }
  }, [apiResponse]);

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

  const handleSubmit = () => {
    const id = editDistrictId;
    const data = {
      name: editDistrictName,
    };
    updateDistrictName.mutate(
      { id, data },
      {
        onSuccess: () => {
          refetch();
          setHighlightedDistrict(id);
          setTimeout(() => setHighlightedDistrict(null), 1000);
        },
      }
    );
    setEditDistrictId(null);
  };

  // Region name update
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
          refetch();
          setEditingRegionNameId(null);
          setEditingRegionName("");
        },
        onError: () => {
          message.error("Xatolik yuz berdi");
        },
      }
    );
  };

  // Merge functions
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
          refetch();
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

  const handleDeleteDistrict = (id: string) => {
    deleteDistrict.mutate(id, {
      onSuccess: () => {
        message.success("Tuman o'chirildi");
        refetch();
      },
      onError: (err: any) => {
        message.error(
          err?.response?.data?.message || "Xatolik yuz berdi"
        );
      },
    });
  };

  const cancelMergeMode = () => {
    setMergeMode(false);
    setSelectedForMerge([]);
    setMergeTargetId(null);
  };

  if (isLoading) return <div className="p-5 text-bp-muted">Loading...</div>;

  return (
    <DragDropContext onDragEnd={handleDragEnd}>
      <div className="flex flex-col gap-[18px]">
        {/* Merge toolbar - faqat superadmin uchun */}
        {isSuperAdmin && (
          <div className="flex flex-wrap items-center gap-2.5">
            {!mergeMode ? (
              <Button
                variant="secondary"
                onClick={() => setMergeMode(true)}
                className="max-md:h-12 max-md:w-full max-md:text-[15px]"
              >
                <Merge size={16} />
                Tumanlarni birlashtirish
              </Button>
            ) : (
              <>
                <span className="text-bp-muted max-md:basis-full">
                  Birlashtirish uchun tumanlarni tanlang ({selectedForMerge.length}{" "}
                  ta tanlangan)
                </span>
                <Button
                  variant="primary"
                  onClick={handleMergeConfirm}
                  disabled={selectedForMerge.length < 2}
                  className="max-md:h-11 max-md:flex-1"
                >
                  <Check size={16} />
                  Birlashtirish
                </Button>
                <Button
                  variant="secondary"
                  onClick={cancelMergeMode}
                  className="max-md:h-11 max-md:flex-1"
                >
                  <X size={16} />
                  Bekor qilish
                </Button>
              </>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 items-start gap-3 md:grid-cols-2 md:gap-3.5 xl:grid-cols-3">
          {regions.map((region) => (
            <section
              key={region.id}
              className="min-w-0 overflow-hidden rounded-bp-in border border-bp-border bg-bp-card-2"
            >
                <div className="flex items-center justify-between gap-2 border-b border-bp-border py-2.5 pl-3.5 pr-3">
                  {editingRegionNameId === region.id ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        handleRegionNameSubmit(region.id);
                      }}
                      className="flex min-w-0 items-center gap-1.5"
                    >
                      <input
                        value={editingRegionName}
                        onChange={(e) => setEditingRegionName(e.target.value)}
                        className={cx(FIELD, "h-8! w-32 min-w-0 rounded-bp-seg! px-2.5! max-md:h-10! max-md:text-base")}
                        autoFocus
                      />
                      <Button
                        variant="primary"
                        type="submit"
                        className={ICON_BTN}
                      >
                        <Check size={12} />
                      </Button>
                      <Button
                        variant="secondary"
                        onClick={() => {
                          setEditingRegionNameId(null);
                          setEditingRegionName("");
                        }}
                        className={ICON_BTN}
                      >
                        <X size={12} />
                      </Button>
                    </form>
                  ) : (
                    <Tooltip title={region.name}>
                      <span
                        className="min-w-0 cursor-pointer truncate text-sm font-bold text-bp-text transition-colors hover:text-bp-brand-ink"
                        onClick={() => {
                          setEditingRegionNameId(region.id);
                          setEditingRegionName(region.name);
                        }}
                      >
                        {shortRegionName(region.name, 15)}
                      </span>
                    </Tooltip>
                  )}
                  <div className="flex shrink-0 gap-1.5">
                    <Button
                      variant="secondary"
                      className={ICON_BTN}
                      onClick={() => setOpenRegionId(region.id)}
                    >
                      <Plus size={15} />
                    </Button>
                    <Button
                      variant="secondary"
                      className={cx(
                        ICON_BTN,
                        editRegionId === region.id &&
                          "border-bp-focus! bg-bp-brand-soft! text-bp-brand-ink!",
                      )}
                      onClick={() =>
                        setEditRegionId(
                          editRegionId === region.id ? null : region.id
                        )
                      }
                    >
                      <Pencil size={15} />
                    </Button>
                  </div>
                </div>
              <Droppable droppableId={region.id}>
                {(provided) => (
                  <div
                    ref={provided.innerRef}
                    {...provided.droppableProps}
                    className="flex min-h-[40px] flex-wrap gap-1.5 px-3 pb-3 pt-2.5"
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
                                if (mergeMode && isSuperAdmin) {
                                  toggleMergeSelection({
                                    id: district.id,
                                    name: district.name,
                                    regionId: region.id,
                                  });
                                }
                              }}
                              className={`inline-flex h-7 cursor-pointer select-none items-center rounded-bp-seg px-2.5 text-[13px] font-medium transition-colors duration-300 max-md:h-9 max-md:px-3
                                ${
                                  mergeMode && isSelectedForMerge
                                    ? "bg-orange-700 text-white ring-2 ring-orange-100 dark:bg-orange-500/15 dark:text-orange-300 dark:ring-orange-300"
                                    : highlightedDistrict === district.id
                                    ? "bp-primary"
                                    : mergeMode
                                    ? "bg-bp-sub text-bp-text hover:bg-orange-100 dark:hover:bg-orange-500/15"
                                    : "bg-bp-brand-soft text-bp-brand-ink hover:bg-bp-brand-press"
                                }`}
                            >
                              <div className="relative flex items-center gap-1">
                                {editDistrictId &&
                                editDistrictId === district.id ? (
                                  <form
                                    onSubmit={(e) => {
                                      e.preventDefault();
                                      handleSubmit();
                                    }}
                                  >
                                    <input
                                      value={editDistrictName}
                                      onChange={(e) =>
                                        setEditDistrictName(e.target.value)
                                      }
                                      type="text"
                                      className="w-24 bg-transparent text-inherit outline-none"
                                      onClick={(e) => e.stopPropagation()}
                                    />
                                  </form>
                                ) : (
                                  <span
                                    onClick={(e) => {
                                      if (!mergeMode && editRegionId) {
                                        e.stopPropagation();
                                        setEditDistrictId(district.id);
                                        setEditDistrictName(district.name);
                                      }
                                    }}
                                  >
                                    {district.name}
                                  </span>
                                )}

                                {editRegionId === region.id && !mergeMode && (
                                  <div className="flex gap-1 ml-1">
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setEditDistrictId(district.id);
                                        setEditDistrictName(district.name);
                                      }}
                                      className="cursor-pointer opacity-80 transition hover:text-bp-link-hover hover:opacity-100"
                                    >
                                      <Pencil size={12} />
                                    </button>
                                    <Popconfirm
                                      title="Tumanni o'chirish"
                                      description="Bu tumanni o'chirishni xohlaysizmi?"
                                      onConfirm={(e) => {
                                        e?.stopPropagation();
                                        handleDeleteDistrict(district.id);
                                      }}
                                      onCancel={(e) => e?.stopPropagation()}
                                      okText="Ha"
                                      cancelText="Yo'q"
                                      okButtonProps={{ danger: true }}
                                    >
                                      <button
                                        onClick={(e) => e.stopPropagation()}
                                        className="cursor-pointer opacity-80 transition hover:text-bp-danger hover:opacity-100"
                                      >
                                        <Trash2 size={12} />
                                      </button>
                                    </Popconfirm>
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
            </section>
          ))}
        </div>

        {/* Add district modal */}
        <Modal
          title={`${regions.find((r) => r.id === openRegionId)?.name}`}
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
            className={cx(FIELD, "h-11! w-full max-md:h-12! max-md:text-base")}
          />
        </Modal>

        {/* Merge modal - faqat superadmin uchun */}
        {isSuperAdmin && (
          <Modal
            title="Tumanlarni birlashtirish"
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
          <div className="space-y-4">
            <p className="text-sm text-bp-muted">
              Tanlangan tumanlar:{" "}
              <strong className="text-bp-text">{selectedForMerge.map((d) => d.name).join(", ")}</strong>
            </p>
            <p className="text-sm leading-relaxed text-bp-muted">
              Qaysi tumanga birlashtirmoqchisiz? (Boshqa tumanlar o'chiriladi,
              barcha buyurtmalar shu tumanga ko'chiriladi)
            </p>
            <div className="flex flex-wrap gap-2">
              {selectedForMerge.map((district) => (
                <button
                  key={district.id}
                  onClick={() => setMergeTargetId(district.id)}
                  className={`bp-focus inline-flex min-h-11 cursor-pointer items-center rounded-bp-ctl border px-4 font-semibold transition-colors ${
                    mergeTargetId === district.id
                      ? "border-bp-ok bg-bp-ok text-white dark:bg-bp-ok-soft dark:text-bp-ok"
                      : "border-bp-line bg-bp-sub text-bp-text hover:border-bp-line-hover"
                  }`}
                >
                  {district.name}
                </button>
              ))}
            </div>
            {mergeTargetId && (
              <p className="rounded-bp-in bg-bp-ok-soft px-3 py-2.5 text-[13px] text-bp-ok">
                <strong>
                  {selectedForMerge.find((d) => d.id === mergeTargetId)?.name}
                </strong>{" "}
                tumani saqlanadi. Boshqa{" "}
                {selectedForMerge.filter((d) => d.id !== mergeTargetId).length}{" "}
                ta tuman o'chiriladi.
              </p>
            )}
          </div>
          </Modal>
        )}
      </div>
    </DragDropContext>
  );
};

export default memo(Districts);
