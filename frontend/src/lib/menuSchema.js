// Single source of truth cho sidebar menu + permission UI.
// Sidebar import NAV/UNIVERSE_GROUPS; PermissionsTab import ALL_MENU_GROUPS/MENU_BY_PATH.
import {
  LayoutDashboard, MessageSquare, CalendarPlus,
  Globe, Bot, Clapperboard, BarChart2, BrainCircuit, Dna, Film, Network, Satellite, Mic,
  AlertOctagon, Activity, PenTool, BookOpen, GraduationCap, Footprints, Radar, Users, Swords,
  TrendingUp as EvoIcon, GitBranch as ArcIcon, Crown as SocietyIcon,
  Calendar, Image, MessageCircle, DollarSign, Library,
  Flame, Scale, Rss, FlaskConical, ClipboardList, UserCheck, Sliders, TreePine,
  Building2, Gem, Layers, ShieldCheck, LifeBuoy, Workflow, Gauge,
} from 'lucide-react'

// Nhóm "nav" — điều hướng chính (luôn ở đầu sidebar)
export const NAV = [
  { path: '/',          label: 'Tổng quan',    icon: LayoutDashboard },
  { path: '/workspace', label: 'Workspace',    icon: MessageSquare },
  { path: '/planning',  label: 'Lên kế hoạch', icon: CalendarPlus },
  { path: '/guide',     label: 'Hướng Dẫn',    icon: LifeBuoy },
]

// Các nhóm module — gập/mở trong sidebar
export const UNIVERSE_GROUPS = [
  {
    id: 'ai',
    label: 'Hệ Thống AI',
    accent: '#a78bfa',
    items: [
      { path: '/workflow',    label: 'Workflow Hệ Thống', icon: Workflow },
      { path: '/orchestrator', label: 'Bộ Não Điều Phối',   icon: Bot },
      { path: '/training',     label: 'Chatbot Huấn Luyện', icon: BrainCircuit },
      { path: '/observe',      label: 'Observability',       icon: Activity },
      { path: '/indicator',    label: 'Chỉ Báo Hoạt Động',   icon: Gauge },
      { path: '/canvas',       label: 'Canvas Intelligence', icon: PenTool },
      { path: '/department',   label: 'Phòng Ban AI',        icon: Building2 },
      { path: '/open',         label: 'Hệ Thống Mở',         icon: Rss },
      { path: '/pool',         label: 'Hồ Tổng Hợp',         icon: Layers },
    ],
  },
  {
    id: 'universe',
    label: 'Thiết Kế Vũ Trụ',
    accent: '#fbbf24',
    items: [
      { path: '/universe',   label: 'Tàng Kinh Các',         icon: Globe },
      { path: '/audience',   label: 'Nhân Khẩu Học',         icon: Users },
      { path: '/power',      label: 'Quyền Lực & Giai Cấp',  icon: Swords },
      { path: '/evolution',  label: 'Cơ Cấu Tiến Hóa',       icon: EvoIcon },
      { path: '/arc',        label: 'Dòng Thời Gian',        icon: ArcIcon },
      { path: '/calendar',   label: 'Lịch Vũ Trụ',           icon: Calendar },
      { path: '/society',    label: 'Xã Hội Vạn Vật',        icon: SocietyIcon },
      { path: '/library',    label: 'Thư Viện 2 Kho',        icon: Library },
      { path: '/memory',     label: 'Bản Đồ Ký Ức',          icon: BrainCircuit },
      { path: '/drama',      label: 'Drama & Âu',            icon: Flame },
      { path: '/sociology',  label: 'Xã Hội Học',            icon: Scale },
      { path: '/timeline',   label: 'Mạng Lưới Sống',        icon: TreePine },
      { path: '/truth',      label: 'Giá Trị & Chân Lý',     icon: Gem },
    ],
  },
  {
    id: 'production',
    label: 'Sản Xuất',
    accent: '#60a5fa',
    items: [
      { path: '/production', label: 'Nhà Máy Lắp Ráp',     icon: Clapperboard },
      { path: '/formula',    label: 'Công Nghệ Lõi',       icon: Dna },
      { path: '/technique',  label: 'Kỹ Xảo',              icon: Film },
      { path: '/thumbnail',  label: 'Thumbnail & Tiêu Đề', icon: Image },
    ],
  },
  {
    id: 'data',
    label: 'Dữ Liệu & Phân Phối',
    accent: '#34d399',
    items: [
      { path: '/distribution', label: 'Phân Phối & Lịch Đăng', icon: Calendar },
      { path: '/analytics',    label: 'Vòng Lặp Tiến Hóa',     icon: BarChart2 },
      { path: '/graph',        label: 'Knowledge Graph',       icon: Network },
      { path: '/platform',     label: 'Thuật Toán Nền Tảng',   icon: Satellite },
      { path: '/events',       label: 'Radar Thực Tế',          icon: Radar },
      { path: '/community',    label: 'Tín Hiệu Cộng Đồng',    icon: MessageCircle },
    ],
  },
  {
    id: 'ops',
    label: 'Học Tập & Vận Hành',
    accent: '#fb7185',
    items: [
      { path: '/learning',    label: 'Vòng Lặp Học Tập',     icon: BookOpen,       badge: 'learning' },
      { path: '/academy',     label: 'Học Viện Đào Tạo',     icon: GraduationCap,  badge: 'academy' },
      { path: '/trail',       label: 'Activity Trail',        icon: Footprints },
      { path: '/voice',       label: 'Tiếng Nói Founder',    icon: Mic },
      { path: '/failure',     label: 'Thư Viện Thất Bại',    icon: AlertOctagon },
      { path: '/compliance',  label: 'Pháp Lý & Compliance', icon: ShieldCheck },
      { path: '/budget',      label: 'Ngân Sách & ROI',       icon: DollarSign },
      { path: '/tech',        label: 'Nghiên Cứu Công Nghệ', icon: FlaskConical },
      { path: '/sop',         label: 'Quy Trình Chuẩn',       icon: ClipboardList },
      { path: '/employee',    label: 'Workflow Nhân Viên',    icon: UserCheck },
      { path: '/control',     label: 'Control Center',        icon: Sliders },
      { path: '/review',      label: 'Review Tự Động',        icon: ShieldCheck },
    ],
  },
]

// Tất cả nhóm (gồm 'nav') — dùng cho permission UI
export const ALL_MENU_GROUPS = [
  { id: 'nav', label: 'Điều Hướng Chính', accent: '#a78bfa', items: NAV },
  ...UNIVERSE_GROUPS,
]

// Map path -> { label, icon, group } — tra cứu nhanh
export const MENU_BY_PATH = (() => {
  const m = {}
  for (const g of ALL_MENU_GROUPS) {
    for (const it of g.items) m[it.path] = { label: it.label, icon: it.icon, group: g.id }
  }
  return m
})()

// Danh sách phẳng mọi path menu (loại /control — role-gated, không phải khoá permission)
export const MENU_PATHS = Object.keys(MENU_BY_PATH).filter(p => p !== '/control')
