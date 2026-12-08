import type { ReactNode } from "react";
import { Alert, Button, Card, Table, Tag, message } from "antd";
import type { ColumnsType } from "antd/es/table";
import { ListChecks } from "lucide-react";
import {
  useElchiConfig,
  type ElchiSoatoReport,
} from "../../../../shared/api/hooks/useElchiConfig";

/**
 * SOATO TEKSHIRUVI — BeePost va Elchi viloyat/tuman kodlari bir xilmi.
 *
 * NEGA KERAK. Tuman moslash SOATO kodiga tayanadi: kod ikki tomonda bir xil
 * bo'lsa, posilka o'sha Elchi tumaniga ketadi. Kodlar jimgina ajralib
 * ketsa (bir tomonda yo'q, dublikat, boshqa viloyatda) pochta darvozada
 * to'xtaydi yoki — eng yomoni — boshqa joyga ketadi. Bu karta jonli holatni
 * ko'rsatadi; hech narsani o'zgartirmaydi.
 *
 * Elchi API'siga tashqi so'rov bo'lgani uchun faqat tugma bosilganda ishlaydi.
 */

type Row = Record<string, unknown>;

interface Section {
  key: string;
  title: string;
  /** Oqibat va nima qilish kerak — operator uchun bitta jumla. */
  hint: string;
  tone: "red" | "orange" | "neutral";
  rows: Row[];
  columns: ColumnsType<Row>;
}

const TONE_COLOR: Record<Section["tone"], string> = {
  red: "red",
  orange: "orange",
  neutral: "default",
};

const col = (title: string, dataIndex: string, render?: (v: unknown, r: Row) => ReactNode) => ({
  title,
  dataIndex,
  key: dataIndex,
  render: render ?? ((v: unknown) => (v == null || v === "" ? "—" : String(v))),
});

const code = (title = "SOATO", dataIndex = "sato_code") =>
  col(title, dataIndex, (v) => (
    <span className="tabular-nums">{v == null || v === "" ? "—" : String(v)}</span>
  ));

const yesNo = (title: string, dataIndex: string) =>
  col(title, dataIndex, (v) =>
    v ? <Tag color="green">ha</Tag> : <Tag>yo'q</Tag>,
  );

function buildSections(r: ElchiSoatoReport): Section[] {
  return [
    {
      key: "regions_not_in_elchi",
      title: "Viloyat kodi Elchi'da yo'q",
      hint: "Viloyat kodi ikki tomonda bir xil bo'lishi shart — tuman kodlari shu kod bilan boshlanadi. Elchi bilan kodni kelishing.",
      tone: "red",
      rows: r.regions.not_in_elchi,
      columns: [col("Viloyat", "name"), code()],
    },
    {
      key: "regions_missing_code",
      title: "Viloyatda SOATO kodi yo'q (BeePost)",
      hint: "BeePost bazasida viloyatga rasmiy SOATO kodini yozing.",
      tone: "red",
      rows: r.regions.missing_code,
      columns: [col("Viloyat", "name")],
    },
    {
      key: "districts_not_in_elchi",
      title: "Tuman kodi Elchi'da yo'q",
      hint: "Bu tumanlar avtomatik moslanmaydi va pochta darvozada to'xtaydi. Kodni tekshiring yoki tumanni qo'lda moslang.",
      tone: "red",
      rows: r.districts.not_in_elchi,
      columns: [col("Tuman", "name"), col("Viloyat", "region_name"), code()],
    },
    {
      key: "districts_missing_code",
      title: "Tumanda SOATO kodi yo'q (BeePost)",
      hint: "Kodsiz tuman Elchi bilan moslanmaydi. Rasmiy SOATO kodini yozing.",
      tone: "red",
      rows: r.districts.missing_code,
      columns: [col("Tuman", "name"), col("Viloyat", "region_name")],
    },
    {
      key: "districts_region_mismatch",
      title: "Kod bir xil, lekin Elchi uni BOSHQA viloyatda biladi",
      hint: "Posilka boshqa viloyatga ketishi mumkin edi — bunday tuman moslanmaydi. Qaysi tomonda kod xato ekanini aniqlang.",
      tone: "red",
      rows: r.districts.region_mismatch,
      columns: [
        col("Tuman", "name"),
        code(),
        col("BeePost viloyati", "rizo_region"),
        col("Elchi viloyati", "elchi_region"),
      ],
    },
    {
      key: "districts_wrong_prefix",
      title: "Tuman kodi o'z viloyati kodi bilan boshlanmaydi (BeePost)",
      hint: "SOATO'da tuman kodi viloyat kodi bilan boshlanadi (1708 → 1708204). Kod yoki tumanning viloyati xato yozilgan.",
      tone: "red",
      rows: r.districts.wrong_prefix,
      columns: [
        col("Tuman", "name"),
        col("Viloyat", "region_name"),
        code(),
        code("Viloyat kodi", "region_sato"),
      ],
    },
    {
      key: "mapping_code_mismatch",
      title: "Moslama BOSHQA kodli Elchi tumaniga ishora qiladi",
      hint: "Posilka boshqa tumanga ketishi mumkin. Avtomatik moslamani «SOATO bo'yicha moslash» tuzatadi; qo'lda moslamani qayta tanlang.",
      tone: "red",
      rows: r.mapping.code_mismatch,
      columns: [
        col("Tuman", "name"),
        code("BeePost kodi", "rizo_sato"),
        col("Elchi tumani", "elchi_name"),
        code("Elchi kodi", "elchi_sato"),
        yesNo("Qo'lda", "manual"),
        yesNo("Darvoza ochiq", "is_enabled"),
      ],
    },
    {
      key: "mapping_remote_missing",
      title: "Moslama Elchi ro'yxatida yo'q tumanga ishora qiladi",
      hint: "Elchi bu tumanni o'chirgan yoki o'zgartirgan. «SOATO bo'yicha moslash»ni bosing yoki qo'lda qayta moslang.",
      tone: "red",
      rows: r.mapping.remote_missing,
      columns: [
        col("Tuman", "name"),
        col("Elchi id", "elchi_district_id"),
        yesNo("Darvoza ochiq", "is_enabled"),
      ],
    },
    {
      key: "districts_elchi_duplicates",
      title: "Bitta kod Elchi'da bir necha tumanda",
      hint: "Elchi bazasida dublikat (ko'pincha eski yozuv). Moslash to'g'ri nomlisini tanlaydi, lekin Elchi bilan tozalashni kelishing.",
      tone: "orange",
      rows: r.districts.elchi_duplicates,
      columns: [
        code(),
        col("Elchi tumanlari", "candidates", (v) =>
          (v as Array<{ elchi_id: string; name: string }>)
            .map((c) => `${c.name} (#${c.elchi_id})`)
            .join(", "),
        ),
      ],
    },
    {
      key: "districts_rizo_duplicates",
      title: "Bitta kod BeePost'da bir necha tumanda",
      hint: "BeePost bazasida dublikat tuman. Ortiqchasini birlashtiring.",
      tone: "orange",
      rows: r.districts.rizo_duplicates,
      columns: [code(), col("Tumanlar", "names", (v) => (v as string[]).join(", "))],
    },
    {
      key: "districts_name_differs",
      title: "Kod bir xil, nom boshqacha (faqat ma'lumot)",
      hint: "Yetkazishga ta'sir qilmaydi — moslash kod bo'yicha.",
      tone: "neutral",
      rows: r.districts.name_differs,
      columns: [code(), col("BeePost nomi", "rizo_name"), col("Elchi nomi", "elchi_name")],
    },
    {
      key: "regions_name_differs",
      title: "Viloyat nomi boshqacha (faqat ma'lumot)",
      hint: "Yetkazishga ta'sir qilmaydi.",
      tone: "neutral",
      rows: r.regions.name_differs,
      columns: [code(), col("BeePost nomi", "rizo_name"), col("Elchi nomi", "elchi_name")],
    },
    {
      key: "districts_elchi_only",
      title: "Elchi'da bor, BeePost'da yo'q kodlar (faqat ma'lumot)",
      hint: "BeePost bu hududga buyurtma yaratmaydi — muammo emas.",
      tone: "neutral",
      rows: r.districts.elchi_only,
      columns: [col("Elchi tumani", "name"), code(), col("Elchi viloyati", "elchi_region")],
    },
  ].filter((s) => s.rows.length > 0) as Section[];
}

export const ElchiSoatoCheckCard = () => {
  const { soatoCheck } = useElchiConfig();
  const report = soatoCheck.data;

  const run = async () => {
    const res = await soatoCheck.refetch();
    if (res.error) {
      const e = res.error as { response?: { data?: { message?: string } } };
      message.error(e.response?.data?.message ?? "Tekshirib bo'lmadi");
    }
  };

  const sections = report ? buildSections(report) : [];

  return (
    <Card
      title={
        <span className="flex flex-wrap items-center gap-2">
          <ListChecks className="w-4 h-4" /> SOATO tekshiruvi — BeePost ↔ Elchi
          {report && (
            <Tag color={report.ok ? "green" : "red"} className="tabular-nums">
              {report.ok ? "mos" : `muammo: ${report.problems}`}
            </Tag>
          )}
        </span>
      }
      extra={
        <Button loading={soatoCheck.isFetching} onClick={run}>
          {report ? "Qayta tekshirish" : "Tekshirish"}
        </Button>
      }
    >
      {!report ? (
        <p className="m-0 text-sm text-gray-500 dark:text-gray-400">
          Viloyat va tuman kodlari ikki tizimda bir xil ekanini tekshiradi:
          yo'q kodlar, dublikatlar va boshqa viloyatga ketadigan moslamalar.
          Hech narsani o'zgartirmaydi.
        </p>
      ) : (
        <div className="flex flex-col gap-4">
          <Alert
            type={report.ok ? "success" : "error"}
            showIcon
            message={
              report.ok
                ? "Kodlar mos — bloklovchi farq topilmadi"
                : `${report.problems} ta bloklovchi farq topildi`
            }
            description={
              <span className="tabular-nums">
                Mos tumanlar: {report.totals.matched_districts} /{" "}
                {report.totals.rizo_districts}. Viloyatlar: BeePost{" "}
                {report.totals.rizo_regions}, Elchi {report.totals.elchi_regions}.
                Tumanlar: BeePost {report.totals.rizo_districts}, Elchi{" "}
                {report.totals.elchi_districts}.
              </span>
            }
          />
          {sections.map((s) => (
            <div key={s.key} className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-gray-800 dark:text-gray-100">{s.title}</span>
                <Tag color={TONE_COLOR[s.tone]} className="tabular-nums">
                  {s.rows.length}
                </Tag>
              </div>
              <p className="m-0 text-xs leading-normal text-gray-500 dark:text-gray-400">{s.hint}</p>
              <Table<Row>
                size="small"
                rowKey={(row) =>
                  String(row.id ?? row.district_id ?? row.elchi_id ?? row.sato_code)
                }
                columns={s.columns}
                dataSource={s.rows}
                pagination={s.rows.length > 10 ? { pageSize: 10 } : false}
                scroll={{ x: "max-content" }}
              />
            </div>
          ))}
        </div>
      )}
    </Card>
  );
};
