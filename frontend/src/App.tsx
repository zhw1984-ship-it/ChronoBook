import { Navigate, Route, Routes } from "react-router-dom";
import { RequireAuth } from "./auth";
import { AchievementsPage } from "./pages/AchievementsPage";
import { AdminCategoriesPage } from "./pages/AdminCategoriesPage";
import { AdminLedgerDetailPage } from "./pages/AdminLedgerDetailPage";
import { AdminLedgersPage } from "./pages/AdminLedgersPage";
import { AdminRaidsPage } from "./pages/AdminRaidsPage";
import { AdminUsersPage } from "./pages/AdminUsersPage";
import { CategoriesPage } from "./pages/CategoriesPage";
import { CharactersPage } from "./pages/CharactersPage";
import { HomePage } from "./pages/HomePage";
import { NewTransactionPage } from "./pages/NewTransactionPage";
import { NewsPage } from "./pages/NewsPage";
import { ForgotPasswordPage, LoginPage, RegisterPage } from "./pages/AuthPages";
import { PrivacyPolicyPage, UserAgreementPage } from "./pages/LegalPages";
import {
  MobileAchievementsPage,
  MobileCategoriesPage,
  MobileCharactersPage,
  MobileEditPage,
  MobileHomePage,
  MobileDailyLedgerPage,
  MobileMePage,
  MobileNewModePage,
  MobileNewPage,
  MobileRaidLedgerAddPage,
  MobileRaidLedgerDetailPage,
  MobileStatsPage,
} from "./pages/MobilePages";
import {
  MobileLuckyDrawingPage,
  MobileLuckyPage,
  MobileLuckyResultPage,
} from "./pages/MobileLuckyPages";
import { MobileNewsPage } from "./pages/MobileNewsPage";
import { MobileRaidPickerPage } from "./pages/MobileRaidPickerPage";
import { MobilePluginImportPage } from "./pages/MobilePluginImportPage";
import { DownloadPage } from "./pages/DownloadPage";
import { PluginImportPage } from "./pages/PluginImportPage";
import { ProfilePage } from "./pages/ProfilePage";
import { StatsPage } from "./pages/StatsPage";

function HomeEntry() {
  const manual = sessionStorage.getItem("cb_manual_end");
  const isSmall = window.matchMedia("(max-width: 767px)").matches;
  if (isSmall && manual !== "desktop") {
    return <Navigate to="/m" replace />;
  }
  return (
    <RequireAuth>
      <HomePage />
    </RequireAuth>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/m/login" element={<LoginPage />} />
      <Route path="/m/register" element={<RegisterPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/m/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/terms" element={<UserAgreementPage />} />
      <Route path="/privacy" element={<PrivacyPolicyPage />} />
      <Route path="/m/terms" element={<UserAgreementPage />} />
      <Route path="/m/privacy" element={<PrivacyPolicyPage />} />

      <Route path="/" element={<HomeEntry />} />
      <Route
        path="/new"
        element={
          <RequireAuth>
            <NewTransactionPage />
          </RequireAuth>
        }
      />
      <Route
        path="/characters"
        element={
          <RequireAuth>
            <CharactersPage />
          </RequireAuth>
        }
      />
      <Route
        path="/categories"
        element={
          <RequireAuth>
            <CategoriesPage />
          </RequireAuth>
        }
      />
      <Route
        path="/stats"
        element={
          <RequireAuth>
            <StatsPage />
          </RequireAuth>
        }
      />
      <Route
        path="/news"
        element={
          <RequireAuth>
            <NewsPage />
          </RequireAuth>
        }
      />
      <Route path="/download" element={<DownloadPage />} />
      <Route
        path="/profile"
        element={
          <RequireAuth>
            <ProfilePage />
          </RequireAuth>
        }
      />
      <Route
        path="/import"
        element={
          <RequireAuth>
            <PluginImportPage />
          </RequireAuth>
        }
      />
      <Route
        path="/achievements"
        element={
          <RequireAuth>
            <AchievementsPage />
          </RequireAuth>
        }
      />
      <Route
        path="/admin/users"
        element={
          <RequireAuth>
            <AdminUsersPage />
          </RequireAuth>
        }
      />
      <Route
        path="/admin/raids"
        element={
          <RequireAuth>
            <AdminRaidsPage />
          </RequireAuth>
        }
      />
      <Route
        path="/admin/categories"
        element={
          <RequireAuth>
            <AdminCategoriesPage />
          </RequireAuth>
        }
      />
      <Route
        path="/admin/ledgers"
        element={
          <RequireAuth>
            <AdminLedgersPage />
          </RequireAuth>
        }
      />
      <Route
        path="/admin/ledgers/:userId"
        element={
          <RequireAuth>
            <AdminLedgerDetailPage />
          </RequireAuth>
        }
      />

      <Route
        path="/m"
        element={
          <RequireAuth>
            <MobileHomePage />
          </RequireAuth>
        }
      />
      <Route
        path="/m/new"
        element={
          <RequireAuth>
            <MobileNewModePage />
          </RequireAuth>
        }
      />
      <Route
        path="/m/new/:mode"
        element={
          <RequireAuth>
            <MobileNewPage />
          </RequireAuth>
        }
      />
      <Route
        path="/m/daily-ledger/:date"
        element={
          <RequireAuth>
            <MobileDailyLedgerPage />
          </RequireAuth>
        }
      />
      <Route
        path="/m/edit/:id"
        element={
          <RequireAuth>
            <MobileEditPage />
          </RequireAuth>
        }
      />
      <Route
        path="/m/raids"
        element={
          <RequireAuth>
            <MobileRaidPickerPage />
          </RequireAuth>
        }
      />
      <Route
        path="/m/raid-ledger/:id/:character"
        element={
          <RequireAuth>
            <MobileRaidLedgerDetailPage />
          </RequireAuth>
        }
      />
      <Route
        path="/m/raid-ledger/:id/:character/add"
        element={
          <RequireAuth>
            <MobileRaidLedgerAddPage />
          </RequireAuth>
        }
      />
      <Route
        path="/m/characters"
        element={
          <RequireAuth>
            <MobileCharactersPage />
          </RequireAuth>
        }
      />
      <Route
        path="/m/news"
        element={
          <RequireAuth>
            <MobileNewsPage />
          </RequireAuth>
        }
      />
      <Route
        path="/m/achievements"
        element={
          <RequireAuth>
            <MobileAchievementsPage />
          </RequireAuth>
        }
      />
      <Route
        path="/m/stats"
        element={
          <RequireAuth>
            <MobileStatsPage />
          </RequireAuth>
        }
      />
      <Route
        path="/m/categories"
        element={
          <RequireAuth>
            <MobileCategoriesPage />
          </RequireAuth>
        }
      />
      <Route
        path="/m/me"
        element={
          <RequireAuth>
            <MobileMePage />
          </RequireAuth>
        }
      />
      <Route
        path="/m/import"
        element={
          <RequireAuth>
            <MobilePluginImportPage />
          </RequireAuth>
        }
      />
      <Route
        path="/m/lucky"
        element={
          <RequireAuth>
            <MobileLuckyPage />
          </RequireAuth>
        }
      />
      <Route
        path="/m/lucky/drawing"
        element={
          <RequireAuth>
            <MobileLuckyDrawingPage />
          </RequireAuth>
        }
      />
      <Route
        path="/m/lucky/result"
        element={
          <RequireAuth>
            <MobileLuckyResultPage />
          </RequireAuth>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
