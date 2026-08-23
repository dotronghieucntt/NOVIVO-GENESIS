import { HashRouter, Routes, Route, Navigate } from 'react-router-dom'
import { Suspense, lazy } from 'react'
import { Toaster } from 'react-hot-toast'
import { AuthProvider, useAuth } from '@/contexts/AuthContext'
import { ThemeProvider } from '@/contexts/ThemeContext'
import MainLayout from '@/components/Layout/MainLayout'

// Route-level code splitting — 51 pages used to bundle into one 2.87MB chunk.
// Lazy-loading keeps the initial load small; each page loads on first visit.
const LoginPage = lazy(() => import('@/pages/LoginPage'))
const DashboardPage = lazy(() => import('@/pages/DashboardPage'))
const WorkspacePage = lazy(() => import('@/pages/WorkspacePage'))
const PlanningPage = lazy(() => import('@/pages/PlanningPage'))
const GuidePage = lazy(() => import('@/pages/GuidePage'))
const AdminPage = lazy(() => import('@/pages/AdminPage'))
const SettingsPage = lazy(() => import('@/pages/SettingsPage'))
const UniversePage = lazy(() => import('@/pages/UniversePage'))
const OrchestratorPage = lazy(() => import('@/pages/OrchestratorPage'))
const WorkflowPage = lazy(() => import('@/pages/WorkflowPage'))
const ProductionPage = lazy(() => import('@/pages/ProductionPage'))
const AnalyticsPage = lazy(() => import('@/pages/AnalyticsPage'))
const TrainingPage = lazy(() => import('@/pages/TrainingPage'))
const FormulaPage = lazy(() => import('@/pages/FormulaPage'))
const TechniquePage = lazy(() => import('@/pages/TechniquePage'))
const GraphPage = lazy(() => import('@/pages/GraphPage'))
const PlatformPage = lazy(() => import('@/pages/PlatformPage'))
const FounderVoicePage = lazy(() => import('@/pages/FounderVoicePage'))
const FailureLibraryPage = lazy(() => import('@/pages/FailureLibraryPage'))
const CompliancePage = lazy(() => import('@/pages/CompliancePage'))
const ObservabilityPage = lazy(() => import('@/pages/ObservabilityPage'))
const IndicatorPage = lazy(() => import('@/pages/IndicatorPage'))
const CanvasPage = lazy(() => import('@/pages/CanvasPage'))
const LearningPage = lazy(() => import('@/pages/LearningPage'))
const AcademyPage = lazy(() => import('@/pages/AcademyPage'))
const ActivityTrailPage = lazy(() => import('@/pages/ActivityTrailPage'))
const EventRadarPage = lazy(() => import('@/pages/EventRadarPage'))
const AudiencePage = lazy(() => import('@/pages/AudiencePage'))
const PowerMapPage = lazy(() => import('@/pages/PowerMapPage'))
const EvolutionPage = lazy(() => import('@/pages/EvolutionPage'))
const ArcPage = lazy(() => import('@/pages/ArcPage'))
const SocietyPage = lazy(() => import('@/pages/SocietyPage'))
const DistributionPage = lazy(() => import('@/pages/DistributionPage'))
const ThumbnailPage = lazy(() => import('@/pages/ThumbnailPage'))
const CommunityPage = lazy(() => import('@/pages/CommunityPage'))
const BudgetPage = lazy(() => import('@/pages/BudgetPage'))
const LibraryPage = lazy(() => import('@/pages/LibraryPage'))
const DramaPage = lazy(() => import('@/pages/DramaPage'))
const SociologyPage = lazy(() => import('@/pages/SociologyPage'))
const OpenSystemPage = lazy(() => import('@/pages/OpenSystemPage'))
const TechResearchPage = lazy(() => import('@/pages/TechResearchPage'))
const SopPage = lazy(() => import('@/pages/SopPage'))
const EmployeeWorkflowPage = lazy(() => import('@/pages/EmployeeWorkflowPage'))
const ControlCenterPage = lazy(() => import('@/pages/ControlCenterPage'))
const TimelinePage = lazy(() => import('@/pages/TimelinePage'))
const DepartmentPage = lazy(() => import('@/pages/DepartmentPage'))
const TruthPage = lazy(() => import('@/pages/TruthPage'))
const PoolingPage = lazy(() => import('@/pages/PoolingPage'))
const CalendarPage = lazy(() => import('@/pages/CalendarPage'))
const ReviewPage = lazy(() => import('@/pages/ReviewPage'))
const MemoryMapPage = lazy(() => import('@/pages/MemoryMapPage'))

const ADMIN_ROLES = ['admin', 'superadmin', 'manager']

function ProtectedRoute({ children, adminOnly = false }) {
  const { user, loading } = useAuth()
  if (loading) return null
  if (!user) return <Navigate to="/login" replace />
  if (adminOnly && !ADMIN_ROLES.includes(user.role)) return <Navigate to="/" replace />
  return children
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <HashRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <Toaster
            position="top-right"
            toastOptions={{
              style: {
                background: '#1c1c28',
                color: '#f1f1f5',
                border: '1px solid rgba(255,255,255,0.08)',
                borderRadius: '12px',
                fontSize: '14px',
              },
            }}
          />
          <Suspense fallback={null}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route
              path="/"
              element={
                <ProtectedRoute>
                  <MainLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<DashboardPage />} />
              <Route path="workspace" element={<WorkspacePage />} />
              <Route path="planning" element={<PlanningPage />} />
              <Route path="guide" element={<GuidePage />} />
              {/* Universe Engine — 5-layer content factory */}
              <Route path="universe" element={<UniversePage />} />
              <Route path="orchestrator" element={<OrchestratorPage />} />
              {/* Workflow — Bản đồ luồng dữ liệu toàn hệ thống */}
              <Route path="workflow" element={<WorkflowPage />} />
              <Route path="production" element={<ProductionPage />} />
              <Route path="analytics" element={<AnalyticsPage />} />
              {/* Training Chatbot */}
              <Route path="training" element={<TrainingPage />} />
              {/* Công Nghệ Lõi — Viral Formula DB (Module 5) */}
              <Route path="formula" element={<FormulaPage />} />
              {/* Kỹ Xảo — Cinematic Technique Library (Module 6) */}
              <Route path="technique" element={<TechniquePage />} />
              {/* Knowledge Graph — System Self-Map + Readiness Guard (Module 7) */}
              <Route path="graph" element={<GraphPage />} />
              {/* Thuật Toán Nền Tảng — Platform Algorithm Layer (Module 8) */}
              <Route path="platform" element={<PlatformPage />} />
              {/* Compliance — Legal & Copyright */}
              <Route path="compliance" element={<CompliancePage />} />
              {/* Founder Voice — Triết lý thẩm mỹ của Founder */}
              <Route path="voice" element={<FounderVoicePage />} />
              {/* Failure Library — Học từ thất bại có hệ thống */}
              <Route path="failure" element={<FailureLibraryPage />} />
              {/* Observability Layer — Kính hiển vi của hệ thống */}
              <Route path="observe" element={<ObservabilityPage />} />
              {/* Chỉ Báo Hoạt Động — Dashboard đồ thị module nào đang chạy */}
              <Route path="indicator" element={<IndicatorPage />} />
              {/* Canvas Intelligence — Bức tranh ghép của mỗi vũ trụ */}
              <Route path="canvas" element={<CanvasPage />} />
              {/* Active Learning Loop — Vòng lặp học tập chủ động */}
              <Route path="learning" element={<LearningPage />} />
              {/* Staff Training Academy — Học viện đào tạo nhân sự */}
              <Route path="academy" element={<AcademyPage />} />
              {/* Activity Trail — Dấu vết hoạt động (Module 14) */}
              <Route path="trail" element={<ActivityTrailPage />} />
              {/* Event Radar — Sự kiện Thực tế (Module 17) */}
              <Route path="events" element={<EventRadarPage />} />
              {/* Audience Demographics — Nhân khẩu học (Module 18) */}
              <Route path="audience" element={<AudiencePage />} />
              {/* Power Map — Chính Trị / Quyền Lực / Giai Cấp (Module 19) */}
              <Route path="power" element={<PowerMapPage />} />
              {/* Evolution Map — Cơ Cấu Tiến Hóa (Module 20) */}
              <Route path="evolution" element={<EvolutionPage />} />
              {/* Dòng Thời Gian — MacroArc + SeasonArc */}
              <Route path="arc" element={<ArcPage />} />
              {/* Xã Hội Vạn Vật — 7-tier Society (4th Orchestrator prompt layer) */}
              <Route path="society" element={<SocietyPage />} />
              {/* Distribution Scheduler — Phân Phối & Lịch Đăng */}
              <Route path="distribution" element={<DistributionPage />} />
              {/* Thumbnail & Title — A/B Testing */}
              <Route path="thumbnail" element={<ThumbnailPage />} />
              {/* Community Signal — Tín Hiệu Cộng Đồng */}
              <Route path="community" element={<CommunityPage />} />
              {/* Budget & ROI — Ngân Sách & ROI */}
              <Route path="budget" element={<BudgetPage />} />
              {/* Library — Thư Viện 2 Kho (KHO NỘI BỘ + KHO TƯ LIỆU THỰC TẾ) */}
              <Route path="library" element={<LibraryPage />} />
              {/* Drama & Âu — Module 13 */}
              <Route path="drama" element={<DramaPage />} />
              {/* Xã Hội Học — Module 15 */}
              <Route path="sociology" element={<SociologyPage />} />
              {/* Hệ Thống Mở — Module 16 */}
              <Route path="open" element={<OpenSystemPage />} />
              {/* Nghiên Cứu Công Nghệ — Module 14 */}
              <Route path="tech" element={<TechResearchPage />} />
              {/* Standard Operating Procedures */}
              <Route path="sop" element={<SopPage />} />
              {/* Workflow Nhân Viên — Module 24 */}
              <Route path="employee" element={<EmployeeWorkflowPage />} />
              {/* Mạng Lưới Sống — Living Timeline */}
              <Route path="timeline" element={<TimelinePage />} />
              {/* Phòng Ban AI — AI Persona Department */}
              <Route path="department" element={<DepartmentPage />} />
              {/* Giá Trị & Chân Lý — Values & Truth Layer */}
              <Route path="truth" element={<TruthPage />} />
              {/* Pooling Idea — Hồ Tổng Hợp Engine */}
              <Route path="pool" element={<PoolingPage />} />
              {/* Lịch Vũ Trụ — Universe Calendar (xương sống) */}
              <Route path="calendar" element={<CalendarPage />} />
              {/* Review Tự Động — 3-tier LLM pipeline */}
              <Route path="review" element={<ReviewPage />} />
              {/* Bản Đồ Ký Ức — Memory Map (graph sự kiện theo tập) */}
              <Route path="memory" element={<MemoryMapPage />} />
              {/* Control Center — Admin Only */}
              <Route path="control" element={<ProtectedRoute adminOnly><ControlCenterPage /></ProtectedRoute>} />
              <Route
                path="admin"
                element={
                  <ProtectedRoute adminOnly>
                    <AdminPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="settings"
                element={
                  <ProtectedRoute adminOnly>
                    <SettingsPage />
                  </ProtectedRoute>
                }
              />
            </Route>
          </Routes>
          </Suspense>
        </HashRouter>
      </AuthProvider>
    </ThemeProvider>
  )
}
