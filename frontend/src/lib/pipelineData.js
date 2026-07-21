/**
 * pipelineData — Shared pipeline layout constants (single source of truth).
 *
 * Dùng bởi WorkflowPage (bản đồ luồng) và IndicatorPage (chỉ báo hoạt động).
 * Tách ra để tránh drift giữa 2 trang — dữ liệu node phức tạp (24 nodes + edges).
 *
 * Nguồn đối chiếu backend: xem comment ở WorkflowPage.
 */
import {
  Zap, ShieldCheck, ScrollText, Database, Layers, Dna, Film, Satellite, Mic,
  Sparkles, Save, Film as FilmIcon, CheckCircle2, Image as ImageIcon,
  CalendarClock, BarChart2, Lightbulb, Radar, Filter, PenTool, Columns3,
  Search, ClipboardList, Crown, Bot, Clock, FolderSearch, Send, Network, Cpu,
} from 'lucide-react'

// ─── Layout constants ─────────────────────────────────────────────────────────
export const NODE_W = 184
export const NODE_H = 66

// ─── Node type → color (đồng bộ style với GraphPage MODULE_META) ───────────────
export const NODE_TYPES = {
  trigger: { label: 'Trigger',        color: 'text-red-400',    chip: 'bg-red-500/15',    border: 'border-red-500/40',    dot: 'bg-red-400',    mini: 'rgba(248,113,113,0.7)'   },
  gate:    { label: 'Cổng kiểm tra',  color: 'text-amber-400',  chip: 'bg-amber-500/15',  border: 'border-amber-500/40',  dot: 'bg-amber-400',  mini: 'rgba(251,191,36,0.7)'    },
  data:    { label: 'Nguồn dữ liệu',  color: 'text-cyan-400',   chip: 'bg-cyan-500/15',   border: 'border-cyan-500/40',   dot: 'bg-cyan-400',   mini: 'rgba(34,211,238,0.6)'    },
  ai:      { label: 'AI / LLM',       color: 'text-violet-400', chip: 'bg-violet-500/15', border: 'border-violet-500/40', dot: 'bg-violet-400', mini: 'rgba(167,139,250,0.7)'   },
  storage: { label: 'Lưu trữ',        color: 'text-teal-400',   chip: 'bg-teal-500/15',   border: 'border-teal-500/40',   dot: 'bg-teal-400',   mini: 'rgba(45,212,191,0.6)'    },
  output:  { label: 'Đầu ra',         color: 'text-green-400',  chip: 'bg-green-500/15',  border: 'border-green-500/40',  dot: 'bg-green-400',  mini: 'rgba(74,222,128,0.7)'    },
  human:   { label: 'Con người',      color: 'text-pink-400',   chip: 'bg-pink-500/15',   border: 'border-pink-500/40',   dot: 'bg-pink-400',   mini: 'rgba(244,114,182,0.7)'   },
  loop:    { label: 'Vòng lặp',       color: 'text-orange-400', chip: 'bg-orange-500/15', border: 'border-orange-500/40', dot: 'bg-orange-400', mini: 'rgba(251,146,60,0.7)'    },
}

// ══════════════════════════════════════════════════════════════════════════════
// PIPELINE DATA — nodes (x,y topleft, px) + edges (from→to ids)
// ══════════════════════════════════════════════════════════════════════════════
export const PIPELINES = [
  // ───────────── 1. PIPELINE VŨ TRỤ (Universe Engine) ────────────────────────
  {
    id: 'universe',
    label: 'Pipeline Vũ Trụ',
    icon: Sparkles,
    accent: '#a78bfa',
    description: 'Luồng chính: từ trigger → tổng hợp mọi nguồn context → AI sinh Episode → sản xuất → QC → phát hành → feedback học lại.',
    source: 'orchestrator_service.run_orchestrator (L280)',
    runHint: 'Cần universe_id. Mở Orchestrator để chọn vũ trụ → chạy.',
    nodes: [
      { id: 'trigger',  label: 'Trigger Run',          sub: 'POST /orchestrator/run',            type: 'trigger', icon: Zap,          x: 0,    y: 262,
        desc: 'Kích hoạt pipeline tạo 1 tập mới cho 1 vũ trụ.',
        inputs: ['universe_id'], outputs: ['Episode(queued)'],
        params: [{ k: 'universe_id', v: 'đích vũ trụ' }, { k: 'hint', v: 'tuỳ chọn' }],
        modulePath: '/orchestrator', tunePath: '/orchestrator', tuneLabel: 'Mở Orchestrator' },
      { id: 'guard',    label: 'Readiness Guard',       sub: 'Module 7 — cổng sẵn sàng',          type: 'gate',    icon: ShieldCheck,  x: 222,  y: 262,
        desc: 'Kiểm tra vũ trụ đủ "sức khoẻ" (Bộ Luật, Thư Viện, Arc, Xã Hội, Công Nghệ, Kỹ Xảo, Platform). Có BLOCKER → huỷ.',
        inputs: ['universe state'], outputs: ['OK / BLOCKER'],
        params: [{ k: 'readiness', v: 'ok | warning | blocker' }],
        modulePath: '/graph', tunePath: '/graph', tuneLabel: 'Xem Knowledge Graph' },

      // Cột nguồn context (fan-in)
      { id: 'rules',    label: 'Bộ Luật Máu',           sub: 'ViralRules (toàn bộ)',             type: 'data',    icon: ScrollText,   x: 444,  y: 8,
        desc: 'Mọi quy tắc viral đang active — KHÔNG bao giờ lọc, bơm nguyên vào system prompt.',
        inputs: ['DB ViralRules'], outputs: ['system prompt block'],
        params: [{ k: 'nguồn', v: 'active = true' }],
        modulePath: '/admin', tunePath: '/admin', tuneLabel: 'Quản lý ViralRules' },
      { id: 'memory',   label: 'Memory / RAG',          sub: 'ChromaDB + training',               type: 'data',    icon: Database,     x: 444,  y: 92,
        desc: 'Ngữ cảnh nhớ: lore, style bank, training, metrics các tập trước (top-K vector).',
        inputs: ['vector store'], outputs: ['agent context block'],
        params: [{ k: 'top_k', v: 'K chunks' }],
        modulePath: '/library', tunePath: '/library', tuneLabel: 'Thư Viện 2 Kho' },
      { id: 'lore',     label: 'Lore · Arc · Timeline', sub: 'Arc + Society + Timeline',          type: 'data',    icon: Layers,       x: 444,  y: 176,
        desc: 'Trạng thái cốt truyện: đang ở đâu trong MacroArc/SeasonArc + mạng lưới timeline phi tuyến.',
        inputs: ['arc_service', 'timeline_service'], outputs: ['narrative block'],
        params: [{ k: 'callback_window', v: '3 tập gần nhất' }],
        modulePath: '/arc', tunePath: '/arc', tuneLabel: 'Dòng Thời Gian' },
      { id: 'formula',  label: 'Công Nghệ Lõi (M5)',    sub: 'Top-K viral formula',              type: 'data',    icon: Dna,          x: 444,  y: 260,
        desc: 'Top-K công thức viral mạnh nhất áp dụng cho topic này.',
        inputs: ['Formula DB'], outputs: ['formula block'],
        params: [{ k: 'top_k', v: 'K công thức' }],
        modulePath: '/formula', tunePath: '/formula', tuneLabel: 'Công Nghệ Lõi' },
      { id: 'technique',label: 'Kỹ Xảo (M6)',           sub: 'Top-K cinematic',                  type: 'data',    icon: Film,         x: 444,  y: 344,
        desc: 'Top-K kỹ xảo điện ảnh phù hợp cảm xúc/cảnh.',
        inputs: ['Technique DB'], outputs: ['technique block'],
        params: [{ k: 'top_k', v: 'K kỹ xảo' }],
        modulePath: '/technique', tunePath: '/technique', tuneLabel: 'Thư Viện Kỹ Xảo' },
      { id: 'platform', label: 'Thuật Toán (M8)',       sub: 'Platform rules',                   type: 'data',    icon: Satellite,    x: 444,  y: 428,
        desc: 'Quy tắc thuật toán nền tảng (YouTube/TikTok/Reels) áp dụng cho lần tạo này.',
        inputs: ['Platform DB'], outputs: ['platform block'],
        params: [{ k: 'platform', v: 'đích phát hành' }],
        modulePath: '/platform', tunePath: '/platform', tuneLabel: 'Thuật Toán Nền Tảng' },
      { id: 'founder',  label: 'Founder · Failure',     sub: 'Voice + Failure + Canvas',         type: 'data',    icon: Mic,          x: 444,  y: 512,
        desc: 'Triết lý Founder, bài học thất bại, mảnh ghép Canvas — lớp định hướng thẩm mỹ.',
        inputs: ['Voice/Failure/Canvas'], outputs: ['style block'],
        params: [{ k: 'layers', v: 'voice, failure, canvas' }],
        modulePath: '/voice', tunePath: '/voice', tuneLabel: 'Tiếng Nói Founder' },

      // Node AI trung tâm
      { id: 'gemini',   label: 'AI Generate',           sub: 'Sinh Episode JSON',                type: 'ai',      icon: Sparkles,     x: 666,  y: 262,
        desc: 'Một lời gọi AI duy nhất, ghép toàn bộ system + user prompt → trả JSON nghiêm ngặt (title, hook, scenes[], cliffhanger...). Fallback tự động theo provider.',
        inputs: ['system prompt', '8 context blocks'], outputs: ['Episode JSON'],
        params: [{ k: 'model', v: 'AI (DB-first)' }, { k: 'fallback', v: 'auto' }, { k: 'output', v: 'strict JSON' }],
        modulePath: '/settings', tunePath: '/settings', tuneLabel: 'Cấu hình AI / Keys' },
      { id: 'save',     label: 'Lưu Episode',           sub: 'status = scripted',                type: 'storage', icon: Save,         x: 888,  y: 262,
        desc: 'Lưu tập vào DB với timeline.json, trạng thái chuyển sang "scripted".',
        inputs: ['Episode JSON'], outputs: ['Episode(scripted)'],
        params: [{ k: 'status', v: 'queued→generating→scripted' }],
        modulePath: '/orchestrator', tunePath: '/orchestrator', tuneLabel: 'Xem danh sách tập' },
      { id: 'stageA',   label: 'Stage A — Assets',      sub: 'Sinh tài nguyên',                  type: 'ai',      icon: Cpu,          x: 1110, y: 262,
        desc: 'Sinh/tải tài nguyên (ảnh, voice, SFX) cho từng scene.',
        inputs: ['Episode scenes'], outputs: ['asset pack'],
        params: [{ k: 'provider', v: 'asset gen' }],
        modulePath: '/production', tunePath: '/production', tuneLabel: 'Nhà Máy Lắp Ráp' },
      { id: 'stageB',   label: 'Stage B — FFmpeg',      sub: 'Lắp ghép → rough_cut',             type: 'ai',      icon: FilmIcon,     x: 1332, y: 262,
        desc: 'FFmpeg assemble các asset thành rough_cut.mp4.',
        inputs: ['asset pack'], outputs: ['rough_cut.mp4'],
        params: [{ k: 'output', v: 'rough_cut' }],
        modulePath: '/production', tunePath: '/production', tuneLabel: 'Nhà Máy Lắp Ráp' },
      { id: 'qc',       label: 'QC + Approve',          sub: 'Cổng con người',                   type: 'human',   icon: CheckCircle2, x: 1554, y: 262,
        desc: 'Checklist QC 10 điểm + so sánh, người duyệt → published.',
        inputs: ['rough_cut.mp4'], outputs: ['approved | reject'],
        params: [{ k: 'checklist', v: '10 điểm' }, { k: 'gate', v: 'human' }],
        modulePath: '/production', tunePath: '/production', tuneLabel: 'Bảng QC' },
      { id: 'thumbnail',label: 'Thumbnail A/B',         sub: '8 psychology triggers',            type: 'ai',      icon: ImageIcon,    x: 1776, y: 262,
        desc: 'Sinh 2 biến thể thumbnail + tiêu đề theo 8 trigger tâm lý (curiosity, danger, ...).',
        inputs: ['Episode'], outputs: ['2 variants'],
        params: [{ k: 'variants', v: '2' }, { k: 'triggers', v: '8 loại' }],
        modulePath: '/thumbnail', tunePath: '/thumbnail', tuneLabel: 'Thumbnail & Tiêu Đề' },
      { id: 'distribution', label: 'Distribution',      sub: 'Lịch đăng tối ưu',                 type: 'output',  icon: CalendarClock,x: 1998, y: 262,
        desc: 'Lên lịch đăng theo khung giờ tối ưu từng nền tảng.',
        inputs: ['Episode approved'], outputs: ['schedule'],
        params: [{ k: 'per_platform', v: 'optimal time' }],
        modulePath: '/distribution', tunePath: '/distribution', tuneLabel: 'Phân Phối & Lịch Đăng' },
      { id: 'analytics',label: 'Analytics Feedback',    sub: 'self-correction',                  type: 'loop',    icon: BarChart2,    x: 2220, y: 262,
        desc: 'Thu metrics → run_self_correction → re-index ChromaDB → nuôi lại Memory cho tập sau.',
        inputs: ['metrics'], outputs: ['memory reindex'],
        params: [{ k: 'loop', v: 'feedback → RAG' }],
        modulePath: '/analytics', tunePath: '/analytics', tuneLabel: 'Vòng Lặp Tiến Hóa' },
    ],
    edges: [
      { from: 'trigger', to: 'guard' },
      // fan-out guard → sources
      { from: 'guard', to: 'rules' }, { from: 'guard', to: 'memory' }, { from: 'guard', to: 'lore' },
      { from: 'guard', to: 'formula' }, { from: 'guard', to: 'technique' }, { from: 'guard', to: 'platform' }, { from: 'guard', to: 'founder' },
      // fan-in sources → gemini
      { from: 'rules', to: 'gemini' }, { from: 'memory', to: 'gemini' }, { from: 'lore', to: 'gemini' },
      { from: 'formula', to: 'gemini' }, { from: 'technique', to: 'gemini' }, { from: 'platform', to: 'gemini' }, { from: 'founder', to: 'gemini' },
      // linear production chain
      { from: 'gemini', to: 'save' }, { from: 'save', to: 'stageA' }, { from: 'stageA', to: 'stageB' },
      { from: 'stageB', to: 'qc' }, { from: 'qc', to: 'thumbnail' }, { from: 'thumbnail', to: 'distribution' },
      { from: 'distribution', to: 'analytics' },
      // feedback loop
      { from: 'analytics', to: 'memory', dashed: true, loop: true, label: 'feedback' },
    ],
  },

  // ───────────── 2. KẾ HOẠCH (lightweight planning) ─────────────────────────
  {
    id: 'planning',
    label: 'Pipeline Kế Hoạch',
    icon: Lightbulb,
    accent: '#fbbf24',
    description: 'Luồng nhẹ: gợi ý chủ đề → viết kịch bản TikTok/Reels → thả vào Kanban.',
    source: 'agent_service.generate_daily_topics / write_script (L725/887)',
    runHint: 'Sinh gợi ý chủ đề mới (tuỳ chọn theo vũ trụ).',
    nodes: [
      { id: 'trigger',  label: 'Trigger Ideas',      sub: 'POST /planning/topics',  type: 'trigger', icon: Zap,      x: 0,    y: 120,
        desc: 'Yêu cầu gợi ý chủ đề (tuỳ chọn theo 1 vũ trụ).',
        inputs: ['topic hint'], outputs: ['topics[]'],
        params: [], modulePath: '/planning', tunePath: '/planning', tuneLabel: 'Trang Lên Kế Hoạch' },
      { id: 'trend',    label: 'Trend Search',        sub: 'Tavily',                type: 'data',    icon: Radar,    x: 230,  y: 120,
        desc: 'Tìm xu hướng thực tế qua Tavily.',
        inputs: ['query'], outputs: ['trend context'],
        params: [{ k: 'provider', v: 'tavily' }], modulePath: '/events', tunePath: '/settings', tuneLabel: 'Cấu hình Tavily' },
      { id: 'rag',      label: 'RAG Context',         sub: 'ChromaDB',              type: 'data',    icon: Database, x: 460,  y: 120,
        desc: 'Lấy ngữ cảnh phong phú từ thư viện vector.',
        inputs: ['vector store'], outputs: ['context'],
        params: [{ k: 'top_k', v: 'K chunks' }], modulePath: '/library', tunePath: '/library', tuneLabel: 'Thư Viện 2 Kho' },
      { id: 'dedupe',   label: 'Anti-Duplicate',      sub: 'SequenceMatcher',       type: 'gate',    icon: Filter,   x: 690,  y: 120,
        desc: 'Loại trùng với 60 chủ đề gần nhất.',
        inputs: ['candidates', 'history(60)'], outputs: ['unique topics'],
        params: [{ k: 'window', v: '60 topics' }], modulePath: '/planning', tunePath: '/planning', tuneLabel: 'Trang Lên Kế Hoạch' },
      { id: 'gen',      label: 'Generate Topics',     sub: 'AI',                     type: 'ai',      icon: Sparkles, x: 920,  y: 120,
        desc: 'AI sinh JSON mảng topics (title, angle, hook, duration, tags).',
        inputs: ['context', 'trends'], outputs: ['topics[]'],
        params: [{ k: 'model', v: 'AI' }], modulePath: '/settings', tunePath: '/settings', tuneLabel: 'Cấu hình AI' },
      { id: 'script',   label: 'Write Script',        sub: 'POST /planning/script', type: 'ai',      icon: PenTool,  x: 1150, y: 120,
        desc: 'Viết kịch bản đầy đủ TikTok/Reels cho chủ đề đã chọn.',
        inputs: ['topic'], outputs: ['full script'],
        params: [{ k: 'format', v: 'tiktok/reels' }], modulePath: '/planning', tunePath: '/planning', tuneLabel: 'Trang Lên Kế Hoạch' },
      { id: 'kanban',   label: 'Kanban',              sub: 'ContentHistory',        type: 'output',  icon: Columns3, x: 1380, y: 120,
        desc: 'Kịch bản rơi vào bảng Kanban để theo dõi.',
        inputs: ['script'], outputs: ['card'],
        params: [], modulePath: '/workspace', tunePath: '/workspace', tuneLabel: 'Mở Workspace' },
    ],
    edges: [
      { from: 'trigger', to: 'trend' }, { from: 'trend', to: 'rag' }, { from: 'rag', to: 'dedupe' },
      { from: 'dedupe', to: 'gen' }, { from: 'gen', to: 'script' }, { from: 'script', to: 'kanban' },
    ],
  },

  // ───────────── 3. PHÒNG BAN AI (multi-agent department) ────────────────────
  {
    id: 'department',
    label: 'Phòng Ban AI',
    icon: Bot,
    accent: '#60a5fa',
    description: '6 persona AI cộng tác theo dây chuyền, chốt bởi Orchestrator.',
    source: 'department_service (Trend Spotter → ... → Orchestrator)',
    runHint: 'Bộ não 6 persona chạy nền. Mở Phòng Ban để xem trạng thái.',
    nodes: [
      { id: 'trend',    label: 'Trend Spotter',       sub: 'Persona 1',  type: 'data',    icon: Radar,         x: 0,    y: 120,
        desc: 'Quét xu hướng định kỳ (mỗi 6h) để đề xuất chủ đề tiềm năng.',
        inputs: ['web/events'], outputs: ['trend leads'],
        params: [{ k: 'cycle', v: '6h' }], modulePath: '/department', tunePath: '/department', tuneLabel: 'Phòng Ban AI' },
      { id: 'research', label: 'Research Analyst',    sub: 'Persona 2',  type: 'data',    icon: Search,        x: 230,  y: 120,
        desc: 'Đào sâu góc nhìn + dữ liệu cho mỗi lead.',
        inputs: ['leads'], outputs: ['research brief'],
        params: [], modulePath: '/department', tunePath: '/department', tuneLabel: 'Phòng Ban AI' },
      { id: 'writer',   label: 'Senior Writer',       sub: 'Persona 3',  type: 'ai',      icon: PenTool,       x: 460,  y: 120,
        desc: 'Viết kịch bản ứng viên từ brief.',
        inputs: ['brief'], outputs: ['draft script'],
        params: [], modulePath: '/department', tunePath: '/department', tuneLabel: 'Phòng Ban AI' },
      { id: 'qc',       label: 'QC',                  sub: 'Persona 4',  type: 'gate',    icon: ShieldCheck,   x: 690,  y: 120,
        desc: 'Kiểm chất lượng kịch bản trước khi lên kế hoạch.',
        inputs: ['draft'], outputs: ['qc pass'],
        params: [], modulePath: '/department', tunePath: '/department', tuneLabel: 'Phòng Ban AI' },
      { id: 'manager',  label: 'Content Manager',     sub: 'Persona 5',  type: 'ai',      icon: ClipboardList, x: 920,  y: 120,
        desc: 'Sắp lịch + phân bổ tài nguyên cho kịch bản đạt.',
        inputs: ['qc pass'], outputs: ['plan'],
        params: [], modulePath: '/department', tunePath: '/department', tuneLabel: 'Phòng Ban AI' },
      { id: 'director', label: 'Creative Director',   sub: 'Persona 6',  type: 'human',   icon: Crown,         x: 1150, y: 120,
        desc: 'Góc nhìn chiến lược, chốt hướng sáng tạo.',
        inputs: ['plan'], outputs: ['direction'],
        params: [], modulePath: '/department', tunePath: '/department', tuneLabel: 'Phòng Ban AI' },
      { id: 'orch',     label: 'Orchestrator',        sub: 'Chốt',       type: 'output',  icon: Bot,           x: 1380, y: 120,
        desc: 'Tổng hợp → đẩy vào pipeline sản xuất.',
        inputs: ['direction'], outputs: ['episode trigger'],
        params: [], modulePath: '/orchestrator', tunePath: '/orchestrator', tuneLabel: 'Bộ Não Điều Phối' },
    ],
    edges: [
      { from: 'trend', to: 'research' }, { from: 'research', to: 'writer' }, { from: 'writer', to: 'qc' },
      { from: 'qc', to: 'manager' }, { from: 'manager', to: 'director' }, { from: 'director', to: 'orch' },
    ],
  },

  // ───────────── 4. REVIEW 3-TẦNG (background AI review) ─────────────────────
  {
    id: 'review',
    label: 'Review 3-Tầng',
    icon: ShieldCheck,
    accent: '#fb7185',
    description: 'Pipeline AI rà soát code/hệ thống định kỳ: Worker → Aggregator → Judge → UpgradeProposal.',
    source: 'review_worker/aggregator/judge_service + _async_review_scheduler (main.py:489)',
    runHint: 'Kích hoạt chu kỳ review ngay (bỏ qua chờ 6h).',
    nodes: [
      { id: 'scheduler',label: 'Scheduler',           sub: 'mỗi REVIEW_CYCLE_HOURS', type: 'trigger', icon: Clock,       x: 0,    y: 120,
        desc: 'Chạy nền mỗi 6h (REVIEW_CYCLE_HOURS).',
        inputs: ['timer'], outputs: ['cycle start'],
        params: [{ k: 'cycle_hours', v: '6' }], modulePath: '/review', tunePath: '/settings', tuneLabel: 'Cấu hình chu kỳ' },
      { id: 'collect',  label: 'Collect Files',        sub: 'Quét sources',          type: 'data',    icon: FolderSearch, x: 230, y: 120,
        desc: 'Thu thập các file nguồn cần rà soát trong chu kỳ.',
        inputs: ['repo/sources'], outputs: ['file batch'],
        params: [], modulePath: '/review', tunePath: '/review', tuneLabel: 'Review Tự Động' },
      { id: 'worker',   label: 'Tầng 1 · Worker',      sub: 'claude-haiku-4-5',     type: 'ai',      icon: Zap,         x: 460,  y: 120,
        desc: 'Nhanh/rẻ, đọc mọi file, thả finding. Fallback tự động khi lỗi.',
        inputs: ['files'], outputs: ['raw findings'],
        params: [{ k: 'model', v: 'claude-haiku-4-5' }, { k: 'fallback', v: 'auto' }], modulePath: '/review', tunePath: '/settings', tuneLabel: 'Cấu hình Worker' },
      { id: 'aggregator', label: 'Tầng 2 · Aggregator', sub: 'claude-sonnet-4-6',   type: 'ai',      icon: Layers,      x: 690,  y: 120,
        desc: 'Gộp + dedup findings, tìm pattern. Fallback tự động.',
        inputs: ['raw findings'], outputs: ['deduped + patterns'],
        params: [{ k: 'model', v: 'claude-sonnet-4-6' }], modulePath: '/review', tunePath: '/settings', tuneLabel: 'Cấu hình Aggregator' },
      { id: 'judge',    label: 'Tầng 3 · Judge',       sub: 'claude-opus-4-8',      type: 'ai',      icon: Crown,       x: 920,  y: 120,
        desc: 'Phán quyết cuối, tạo UpgradeProposal. Fallback tự động.',
        inputs: ['patterns'], outputs: ['verdict + proposals'],
        params: [{ k: 'model', v: 'claude-opus-4-8' }], modulePath: '/review', tunePath: '/settings', tuneLabel: 'Cấu hình Judge' },
      { id: 'output',   label: 'Proposal + Telegram',  sub: 'Thông báo Founder',    type: 'output',  icon: Send,        x: 1150, y: 120,
        desc: 'Lưu UpgradeProposal + gửi Telegram cho Founder.',
        inputs: ['verdict'], outputs: ['proposal', 'notify'],
        params: [{ k: 'notify', v: 'telegram' }], modulePath: '/observe', tunePath: '/observe', tuneLabel: 'Observability' },
    ],
    edges: [
      { from: 'scheduler', to: 'collect' }, { from: 'collect', to: 'worker' },
      { from: 'worker', to: 'aggregator' }, { from: 'aggregator', to: 'judge' },
      { from: 'judge', to: 'output' },
    ],
  },

  // ───────────── 5. HỒ TỔNG HỢP (Pool meta-aggregator) ───────────────────────
  {
    id: 'pool',
    label: 'Hồ Tổng Hợp',
    icon: Network,
    accent: '#34d399',
    description: 'Bộ não tổng hợp: gom tín hiệu từ MỌI module → lọc → tổng hợp MasterPrompt → sinh ý tưởng.',
    source: 'pool_service.run_full_engine (L765)',
    runHint: 'Kích hoạt engine tổng hợp (gom + lọc + MasterPrompt).',
    nodes: [
      { id: 'trigger', label: 'Trigger Engine',       sub: 'POST /pool/run',       type: 'trigger', icon: Zap,        x: 0,    y: 120,
        desc: 'Kích hoạt engine tổng hợp.',
        inputs: ['scope'], outputs: ['engine run'],
        params: [], modulePath: '/pool', tunePath: '/pool', tuneLabel: 'Hồ Tổng Hợp' },
      { id: 'collect', label: 'Thu Thập Tín Hiệu',    sub: 'Tất cả module',        type: 'data',    icon: Database,   x: 250,  y: 120,
        desc: 'Gom tín hiệu từ mọi module (quy_tac, thu_vien, arc, society, formula, technique, ...).',
        inputs: ['~25 modules'], outputs: ['signal bag'],
        params: [{ k: 'sources', v: 'MODULE_LABELS' }], modulePath: '/pool', tunePath: '/pool', tuneLabel: 'Hồ Tổng Hợp' },
      { id: 'filter',  label: 'Lọc / Nhóm',           sub: 'claude-haiku-4-5',     type: 'ai',      icon: Filter,     x: 500,  y: 120,
        desc: 'Haiku lọc + nhóm tín hiệu thừa. Fallback tự động.',
        inputs: ['signal bag'], outputs: ['filtered groups'],
        params: [{ k: 'model', v: 'claude-haiku-4-5' }], modulePath: '/settings', tunePath: '/settings', tuneLabel: 'Cấu hình AI' },
      { id: 'synth',   label: 'Tổng Hợp MasterPrompt',sub: 'claude-sonnet-4-6',    type: 'ai',      icon: Sparkles,   x: 750,  y: 120,
        desc: 'Sonnet đúc kết thành 1 MasterPrompt định hướng. Fallback tự động.',
        inputs: ['groups'], outputs: ['MasterPrompt'],
        params: [{ k: 'model', v: 'claude-sonnet-4-6' }], modulePath: '/settings', tunePath: '/settings', tuneLabel: 'Cấu hình AI' },
      { id: 'gen',     label: 'Sinh Ý Tưởng',         sub: 'multi-agent',          type: 'output',  icon: Lightbulb,  x: 1000, y: 120,
        desc: 'Multi-agent dựa trên MasterPrompt sinh ý tưởng hành động.',
        inputs: ['MasterPrompt'], outputs: ['ideas[]'],
        params: [{ k: 'agents', v: 'multi' }], modulePath: '/pool', tunePath: '/pool', tuneLabel: 'Hồ Tổng Hợp' },
    ],
    edges: [
      { from: 'trigger', to: 'collect' }, { from: 'collect', to: 'filter' },
      { from: 'filter', to: 'synth' }, { from: 'synth', to: 'gen' },
    ],
  },
]

// ─── Edge path generator (n8n-style horizontal bezier) ────────────────────────
export function edgePath(from, to, opts = {}) {
  if (opts.loop) {
    const a = { x: from.x + NODE_W / 2, y: from.y + NODE_H }
    const b = { x: to.x + NODE_W / 2, y: to.y + NODE_H }
    const dip = Math.max(a.y, b.y) + 96
    return `M ${a.x} ${a.y} C ${a.x} ${dip}, ${b.x} ${dip}, ${b.x} ${b.y}`
  }
  const ax = from.x + NODE_W, ay = from.y + NODE_H / 2
  const bx = to.x,            by = to.y + NODE_H / 2
  const dx = Math.max(36, Math.abs(bx - ax) / 2)
  return `M ${ax} ${ay} C ${ax + dx} ${ay}, ${bx - dx} ${by}, ${bx} ${by}`
}
