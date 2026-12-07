/**
 * «Okean» ikonkalari — Remix Icon (react-icons/ri).
 *
 * Sahifalar avval `lucide-react` ishlatgan; shu modul o'sha nomlarni
 * (House, ShoppingBag, ...) Remix ikonkalariga bog'laydi. Shuning uchun
 * sahifa kodi o'zgarmaydi, faqat import manzili shu faylga almashadi.
 * Nomlar xaritasi dizayn tizimidagi «Ikonkalar» taxtasi bilan bir xil.
 *
 * Lucide bilan moslik:
 *  - standart o'lcham 24 px (react-icons'da 1em edi);
 *  - `strokeWidth` / `absoluteStrokeWidth` qabul qilinadi, lekin bo'yalgan
 *    ikonkada ma'nosi yo'q — e'tiborsiz qoldiriladi;
 *  - yozuvsiz ikonka ekran o'quvchidan yashiriladi (`aria-hidden`).
 *
 * Yangi kodda ham shu fayldan import qiling — to'plam bitta joyda.
 */
import type { ReactElement } from "react";
import type { IconBaseProps, IconType } from "react-icons";
import {
  RiAccountCircleFill,
  RiAddBoxFill,
  RiAddCircleFill,
  RiAddLine,
  RiAlarmWarningFill,
  RiAlertFill,
  RiArchiveFill,
  RiArchiveStackFill,
  RiArrowDownCircleFill,
  RiArrowDownSLine,
  RiArrowGoBackFill,
  RiArrowLeftDownLine,
  RiArrowLeftLine,
  RiArrowLeftRightLine,
  RiArrowLeftSLine,
  RiArrowRightDownLine,
  RiArrowRightLine,
  RiArrowRightSLine,
  RiArrowRightUpLine,
  RiArrowUpCircleFill,
  RiArrowUpSLine,
  RiAttachment2,
  RiAuctionFill,
  RiAwardFill,
  RiBankCardFill,
  RiBankFill,
  RiBarChart2Fill,
  RiBarChartBoxFill,
  RiBarricadeFill,
  RiBillFill,
  RiBox3Fill,
  RiBriefcaseFill,
  RiBuilding2Fill,
  RiCalendar2Fill,
  RiCalendarCheckFill,
  RiCalendarEventFill,
  RiCameraFill,
  RiChargingPile2Fill,
  RiChat4Fill,
  RiCheckDoubleLine,
  RiCheckLine,
  RiCheckboxBlankLine,
  RiCheckboxCircleFill,
  RiCheckboxFill,
  RiClipboardFill,
  RiCloseCircleFill,
  RiCloseLine,
  RiCodeSSlashFill,
  RiCoinsFill,
  RiComputerFill,
  RiCpuFill,
  RiCustomerService2Fill,
  RiDashboard3Fill,
  RiDashboardFill,
  RiDeleteBinFill,
  RiDownload2Fill,
  RiDownloadCloud2Fill,
  RiEdit2Fill,
  RiEditBoxFill,
  RiEqualizer2Fill,
  RiEraserFill,
  RiErrorWarningFill,
  RiExchangeDollarFill,
  RiExternalLinkFill,
  RiEyeFill,
  RiEyeOffFill,
  RiFileCopyFill,
  RiFileEditFill,
  RiFileExcel2Fill,
  RiFileList3Fill,
  RiFilePaper2Fill,
  RiFileTextFill,
  RiFileWarningFill,
  RiFilterFill,
  RiFilterOffFill,
  RiFireFill,
  RiFlashlightFill,
  RiFlashlightLine,
  RiFlaskFill,
  RiFocus3Fill,
  RiForbidFill,
  RiFullscreenExitLine,
  RiFullscreenLine,
  RiFunctions,
  RiGitMergeFill,
  RiGlobalFill,
  RiGroupFill,
  RiHandCoinFill,
  RiHashtag,
  RiHeadphoneFill,
  RiHistoryFill,
  RiHome5Fill,
  RiImageAddFill,
  RiImageFill,
  RiInboxFill,
  RiInboxArchiveFill,
  RiInboxUnarchiveFill,
  RiIndeterminateCircleFill,
  RiInformationFill,
  RiKey2Fill,
  RiLineChartFill,
  RiLinkM,
  RiLinkUnlinkM,
  RiListCheck3,
  RiListUnordered,
  RiLoader4Line,
  RiLockFill,
  RiLockPasswordFill,
  RiLockUnlockFill,
  RiLoginBoxFill,
  RiLogoutBoxRFill,
  RiMagicFill,
  RiMailFill,
  RiMailOpenFill,
  RiMap2Fill,
  RiMapFill,
  RiMapPin2Fill,
  RiMedalFill,
  RiMegaphoneFill,
  RiMenuLine,
  RiMoneyDollarBoxFill,
  RiMoneyDollarCircleFill,
  RiMoonFill,
  RiNodeTree,
  RiNotification3Fill,
  RiPencilFill,
  RiPercentFill,
  RiPhoneFill,
  RiPieChart2Fill,
  RiPlayCircleFill,
  RiPlayFill,
  RiPlug2Fill,
  RiPlugFill,
  RiPriceTag3Fill,
  RiPrinterFill,
  RiPulseFill,
  RiQrCodeFill,
  RiQuestionFill,
  RiRefreshLine,
  RiRepeatLine,
  RiResetLeftFill,
  RiResetRightFill,
  RiRobot2Fill,
  RiSafe2Fill,
  RiSave3Fill,
  RiScales3Fill,
  RiScan2Fill,
  RiSearchEyeFill,
  RiSearchLine,
  RiSendPlaneFill,
  RiSettings3Fill,
  RiSettings4Fill,
  RiShieldCheckFill,
  RiShieldCrossFill,
  RiShieldFill,
  RiShieldFlashFill,
  RiShoppingBag3Fill,
  RiShoppingCart2Fill,
  RiShutDownFill,
  RiShutDownLine,
  RiSkipForwardFill,
  RiSmartphoneFill,
  RiSparkling2Fill,
  RiStackFill,
  RiStarFill,
  RiStethoscopeFill,
  RiStopCircleFill,
  RiStore2Fill,
  RiSubtractLine,
  RiSunFill,
  RiTabletFill,
  RiTimeFill,
  RiTimerFill,
  RiToggleFill,
  RiTranslate2,
  RiTrophyFill,
  RiTruckFill,
  RiUpload2Fill,
  RiUser3Fill,
  RiUserAddFill,
  RiUserFollowFill,
  RiUserSettingsFill,
  RiVerifiedBadgeFill,
  RiVideoOnFill,
  RiVipCrownFill,
  RiWallet3Fill,
  RiWebhookFill,
  RiWifiOffLine,
} from "react-icons/ri";

export interface IconProps extends IconBaseProps {
  strokeWidth?: number | string;
  absoluteStrokeWidth?: boolean;
}

export type Icon = (props: IconProps) => ReactElement;

const make = (Glyph: IconType, name: string): Icon => {
  const Comp = ({ size = 24, ...props }: IconProps) => {
    // Lucide'ga xos prop'lar SVG'ga tushmasin.
    const { strokeWidth, absoluteStrokeWidth, ...rest } = props;
    void strokeWidth;
    void absoluteStrokeWidth;
    const labelled = Boolean(rest.title || rest["aria-label"]);
    return (
      <Glyph
        size={size}
        aria-hidden={labelled ? undefined : true}
        focusable="false"
        {...rest}
      />
    );
  };
  Comp.displayName = name;
  return Comp;
};

export const Activity = make(RiPulseFill, "Activity");
export const AlertCircle = make(RiErrorWarningFill, "AlertCircle");
export const AlertTriangle = make(RiAlertFill, "AlertTriangle");
export const Apple = make(RiBox3Fill, "Apple");
export const Archive = make(RiArchiveFill, "Archive");
export const ArrowDownCircle = make(RiArrowDownCircleFill, "ArrowDownCircle");
export const ArrowDownLeft = make(RiArrowLeftDownLine, "ArrowDownLeft");
export const ArrowDownRight = make(RiArrowRightDownLine, "ArrowDownRight");
export const ArrowLeft = make(RiArrowLeftLine, "ArrowLeft");
export const ArrowLeftRight = make(RiArrowLeftRightLine, "ArrowLeftRight");
export const ArrowRight = make(RiArrowRightLine, "ArrowRight");
export const ArrowUpCircle = make(RiArrowUpCircleFill, "ArrowUpCircle");
export const ArrowUpRight = make(RiArrowRightUpLine, "ArrowUpRight");
export const Award = make(RiAwardFill, "Award");
export const BadgeCheck = make(RiVerifiedBadgeFill, "BadgeCheck");
export const Ban = make(RiForbidFill, "Ban");
export const Banknote = make(RiMoneyDollarBoxFill, "Banknote");
export const BanknoteArrowDown = make(RiSafe2Fill, "BanknoteArrowDown");
export const BanknoteArrowUp = make(RiExchangeDollarFill, "BanknoteArrowUp");
export const BarChart2 = make(RiBarChart2Fill, "BarChart2");
export const BarChart3 = make(RiBarChartBoxFill, "BarChart3");
export const Bell = make(RiNotification3Fill, "Bell");
export const Bot = make(RiRobot2Fill, "Bot");
export const Box = make(RiBox3Fill, "Box");
export const Boxes = make(RiArchiveStackFill, "Boxes");
export const Briefcase = make(RiBriefcaseFill, "Briefcase");
export const Building2 = make(RiBuilding2Fill, "Building2");
export const Cable = make(RiPlug2Fill, "Cable");
export const Calendar = make(RiCalendar2Fill, "Calendar");
export const Calendar1 = make(RiCalendarCheckFill, "Calendar1");
export const CalendarDays = make(RiCalendarEventFill, "CalendarDays");
export const Camera = make(RiCameraFill, "Camera");
export const Check = make(RiCheckLine, "Check");
export const CheckCheck = make(RiCheckDoubleLine, "CheckCheck");
export const CheckCircle = make(RiCheckboxCircleFill, "CheckCircle");
export const CheckCircle2 = make(RiCheckboxCircleFill, "CheckCircle2");
export const CheckSquare = make(RiCheckboxFill, "CheckSquare");
export const ChevronDown = make(RiArrowDownSLine, "ChevronDown");
export const ChevronLeft = make(RiArrowLeftSLine, "ChevronLeft");
export const ChevronRight = make(RiArrowRightSLine, "ChevronRight");
export const ChevronUp = make(RiArrowUpSLine, "ChevronUp");
export const CircleMinus = make(RiIndeterminateCircleFill, "CircleMinus");
export const CirclePlus = make(RiAddCircleFill, "CirclePlus");
export const CircleStop = make(RiStopCircleFill, "CircleStop");
export const Clipboard = make(RiClipboardFill, "Clipboard");
export const ClipboardList = make(RiFileList3Fill, "ClipboardList");
export const Clock = make(RiTimeFill, "Clock");
export const Code = make(RiCodeSSlashFill, "Code");
export const Code2 = make(RiCodeSSlashFill, "Code2");
export const Coins = make(RiCoinsFill, "Coins");
export const Construction = make(RiBarricadeFill, "Construction");
export const Copy = make(RiFileCopyFill, "Copy");
export const Cpu = make(RiCpuFill, "Cpu");
export const CreditCard = make(RiBankCardFill, "CreditCard");
export const Crown = make(RiVipCrownFill, "Crown");
export const DollarSign = make(RiMoneyDollarCircleFill, "DollarSign");
export const Download = make(RiDownload2Fill, "Download");
export const DownloadCloud = make(RiDownloadCloud2Fill, "DownloadCloud");
export const Edit = make(RiEditBoxFill, "Edit");
export const Edit3 = make(RiEdit2Fill, "Edit3");
export const Eraser = make(RiEraserFill, "Eraser");
export const ExternalLink = make(RiExternalLinkFill, "ExternalLink");
export const Eye = make(RiEyeFill, "Eye");
export const EyeOff = make(RiEyeOffFill, "EyeOff");
export const FileSignature = make(RiFileEditFill, "FileSignature");
export const FileSpreadsheet = make(RiFileExcel2Fill, "FileSpreadsheet");
export const FileText = make(RiFileTextFill, "FileText");
export const FileWarning = make(RiFileWarningFill, "FileWarning");
export const Filter = make(RiFilterFill, "Filter");
export const FilterX = make(RiFilterOffFill, "FilterX");
export const Flame = make(RiFireFill, "Flame");
export const FlaskConical = make(RiFlaskFill, "FlaskConical");
export const Gauge = make(RiDashboard3Fill, "Gauge");
export const Gavel = make(RiAuctionFill, "Gavel");
export const GitMerge = make(RiGitMergeFill, "GitMerge");
export const Globe = make(RiGlobalFill, "Globe");
export const Globe2 = make(RiGlobalFill, "Globe2");
export const HandCoins = make(RiHandCoinFill, "HandCoins");
export const Hash = make(RiHashtag, "Hash");
export const Headphones = make(RiHeadphoneFill, "Headphones");
export const HeadphonesIcon = make(RiHeadphoneFill, "HeadphonesIcon");
export const Headset = make(RiCustomerService2Fill, "Headset");
export const HelpCircle = make(RiQuestionFill, "HelpCircle");
export const History = make(RiHistoryFill, "History");
export const Home = make(RiHome5Fill, "Home");
export const House = make(RiHome5Fill, "House");
export const Image = make(RiImageFill, "Image");
export const ImageIcon = make(RiImageFill, "ImageIcon");
export const ImagePlus = make(RiImageAddFill, "ImagePlus");
export const Inbox = make(RiInboxFill, "Inbox");
export const Info = make(RiInformationFill, "Info");
export const Key = make(RiKey2Fill, "Key");
export const KeyRound = make(RiKey2Fill, "KeyRound");
export const Landmark = make(RiBankFill, "Landmark");
export const Languages = make(RiTranslate2, "Languages");
export const Layers = make(RiStackFill, "Layers");
export const LayoutDashboard = make(RiDashboardFill, "LayoutDashboard");
export const LineChart = make(RiLineChartFill, "LineChart");
export const Link2 = make(RiLinkM, "Link2");
export const List = make(RiListUnordered, "List");
export const ListChecks = make(RiListCheck3, "ListChecks");
export const Loader2 = make(RiLoader4Line, "Loader2");
export const Lock = make(RiLockFill, "Lock");
export const LockKeyhole = make(RiLockPasswordFill, "LockKeyhole");
export const LockOpen = make(RiLockUnlockFill, "LockOpen");
export const LogIn = make(RiLoginBoxFill, "LogIn");
export const LogOut = make(RiLogoutBoxRFill, "LogOut");
export const Magnet = make(RiMagicFill, "Magnet");
export const Mail = make(RiMailFill, "Mail");
export const MailOpen = make(RiMailOpenFill, "MailOpen");
export const Map = make(RiMapFill, "Map");
export const MapPin = make(RiMapPin2Fill, "MapPin");
export const MapPinned = make(RiMap2Fill, "MapPinned");
export const Maximize2 = make(RiFullscreenLine, "Maximize2");
export const Medal = make(RiMedalFill, "Medal");
export const Megaphone = make(RiMegaphoneFill, "Megaphone");
export const Menu = make(RiMenuLine, "Menu");
export const Merge = make(RiGitMergeFill, "Merge");
export const MessageSquare = make(RiChat4Fill, "MessageSquare");
export const Minimize2 = make(RiFullscreenExitLine, "Minimize2");
export const Minus = make(RiSubtractLine, "Minus");
export const MinusCircle = make(RiIndeterminateCircleFill, "MinusCircle");
export const Monitor = make(RiComputerFill, "Monitor");
export const Moon = make(RiMoonFill, "Moon");
export const Network = make(RiNodeTree, "Network");
export const Package = make(RiBox3Fill, "Package");
export const PackageCheck = make(RiBox3Fill, "PackageCheck");
export const PackagePlus = make(RiAddBoxFill, "PackagePlus");
export const PackageSearch = make(RiSearchEyeFill, "PackageSearch");
export const PackageX = make(RiInboxUnarchiveFill, "PackageX");
export const Paperclip = make(RiAttachment2, "Paperclip");
export const Pencil = make(RiPencilFill, "Pencil");
export const PencilLine = make(RiEdit2Fill, "PencilLine");
export const Percent = make(RiPercentFill, "Percent");
export const Phone = make(RiPhoneFill, "Phone");
export const PieChart = make(RiPieChart2Fill, "PieChart");
export const Play = make(RiPlayFill, "Play");
export const PlayCircle = make(RiPlayCircleFill, "PlayCircle");
export const Plug = make(RiPlugFill, "Plug");
export const PlugZap = make(RiChargingPile2Fill, "PlugZap");
export const Plus = make(RiAddLine, "Plus");
export const Power = make(RiShutDownFill, "Power");
export const PowerOff = make(RiShutDownLine, "PowerOff");
export const Printer = make(RiPrinterFill, "Printer");
export const QrCode = make(RiQrCodeFill, "QrCode");
export const Receipt = make(RiBillFill, "Receipt");
export const RefreshCcwDot = make(RiRefreshLine, "RefreshCcwDot");
export const RefreshCw = make(RiRefreshLine, "RefreshCw");
export const Repeat = make(RiRepeatLine, "Repeat");
export const RotateCcw = make(RiResetLeftFill, "RotateCcw");
export const RotateCw = make(RiResetRightFill, "RotateCw");
export const Save = make(RiSave3Fill, "Save");
export const Scale = make(RiScales3Fill, "Scale");
export const ScanLine = make(RiScan2Fill, "ScanLine");
export const ScrollText = make(RiFilePaper2Fill, "ScrollText");
export const Search = make(RiSearchLine, "Search");
export const Send = make(RiSendPlaneFill, "Send");
export const Settings = make(RiSettings3Fill, "Settings");
export const Settings2 = make(RiSettings4Fill, "Settings2");
export const Shield = make(RiShieldFill, "Shield");
export const ShieldAlert = make(RiShieldFlashFill, "ShieldAlert");
export const ShieldCheck = make(RiShieldCheckFill, "ShieldCheck");
export const ShieldOff = make(RiShieldCrossFill, "ShieldOff");
export const ShoppingBag = make(RiShoppingBag3Fill, "ShoppingBag");
export const ShoppingCart = make(RiShoppingCart2Fill, "ShoppingCart");
export const Sigma = make(RiFunctions, "Sigma");
export const Siren = make(RiAlarmWarningFill, "Siren");
export const SkipForward = make(RiSkipForwardFill, "SkipForward");
export const SlidersHorizontal = make(RiEqualizer2Fill, "SlidersHorizontal");
export const Smartphone = make(RiSmartphoneFill, "Smartphone");
export const Sparkles = make(RiSparkling2Fill, "Sparkles");
export const Square = make(RiCheckboxBlankLine, "Square");
export const Star = make(RiStarFill, "Star");
export const Stethoscope = make(RiStethoscopeFill, "Stethoscope");
export const Store = make(RiStore2Fill, "Store");
export const Sun = make(RiSunFill, "Sun");
export const Tablet = make(RiTabletFill, "Tablet");
export const Tag = make(RiPriceTag3Fill, "Tag");
export const Target = make(RiFocus3Fill, "Target");
export const Timer = make(RiTimerFill, "Timer");
export const ToggleLeft = make(RiToggleFill, "ToggleLeft");
export const Trash2 = make(RiDeleteBinFill, "Trash2");
export const TrendingDown = make(RiArrowRightDownLine, "TrendingDown");
export const TrendingUp = make(RiArrowRightUpLine, "TrendingUp");
export const Trophy = make(RiTrophyFill, "Trophy");
export const Truck = make(RiTruckFill, "Truck");
export const Undo2 = make(RiArrowGoBackFill, "Undo2");
export const Unlink = make(RiLinkUnlinkM, "Unlink");
export const Upload = make(RiUpload2Fill, "Upload");
export const User = make(RiUser3Fill, "User");
export const UserCheck = make(RiUserFollowFill, "UserCheck");
export const UserCircle = make(RiAccountCircleFill, "UserCircle");
export const UserCog = make(RiUserSettingsFill, "UserCog");
export const UserPlus = make(RiUserAddFill, "UserPlus");
export const UserRound = make(RiUser3Fill, "UserRound");
export const Users = make(RiGroupFill, "Users");
export const Video = make(RiVideoOnFill, "Video");
export const Wallet = make(RiWallet3Fill, "Wallet");
export const Warehouse = make(RiInboxArchiveFill, "Warehouse");
export const Webhook = make(RiWebhookFill, "Webhook");
export const WifiOff = make(RiWifiOffLine, "WifiOff");
export const X = make(RiCloseLine, "X");
export const XCircle = make(RiCloseCircleFill, "XCircle");
export const Zap = make(RiFlashlightFill, "Zap");
export const ZapOff = make(RiFlashlightLine, "ZapOff");
