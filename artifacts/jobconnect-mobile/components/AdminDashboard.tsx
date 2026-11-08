import { Feather } from '@expo/vector-icons';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '@/hooks/useColors';
import {
  adminErrorMessage,
  adminLoadDashboard,
  adminLoadReports,
  adminUpdateReport,
  type AdminDashboard as DashboardData,
  type AdminPostReport,
  type AdminReportUpdateStatus,
  type AdminSession,
} from '@/lib/adminApi';

type Props = { session: AdminSession | null; preview?: boolean; onLogout: () => void };

const PREVIEW_DASHBOARD: DashboardData = {
  totalMembers: 248,
  activeMembers: 221,
  deactivatedMembers: 8,
  deletedMembers: 0,
  totalPosts: 96,
  availableJobs: 34,
  unavailableJobs: 12,
  pendingReports: 3,
  asOf: '2026-11-04T09:30:00.000Z',
};

const PREVIEW_REPORTS: AdminPostReport[] = [
  {
    id: 'preview-report-1',
    postId: null,
    postBody: 'Looking for two people to help with garden cleanup this Saturday.',
    postAuthor: 'Community member',
    reporterUsername: 'member_sample',
    reporterName: 'Sample Reporter',
    reportedUsername: 'community_member',
    reportedName: 'Community Member',
    reportCount: 2,
    reason: 'This listing may be a duplicate.',
    status: 'pending',
    createdAt: '2026-11-04T08:45:00.000Z',
    reviewedAt: null,
  },
  {
    id: 'preview-report-2',
    postId: null,
    postBody: 'Offering home baking for local events and small gatherings.',
    postAuthor: 'Local baker',
    reporterUsername: 'neighbor_sample',
    reporterName: 'Sample Neighbor',
    reportedUsername: 'local_baker',
    reportedName: 'Local Baker',
    reportCount: 1,
    reason: 'The post may contain misleading information.',
    status: 'pending',
    createdAt: '2026-11-03T14:15:00.000Z',
    reviewedAt: null,
  },
];

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character] ?? character);

const formatDate = (value: string) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(undefined, {
    month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit',
  }).format(date);
};

export default function AdminDashboard({ session, preview = false, onLogout }: Props) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const compact = width < 700;
  const [dashboard, setDashboard] = useState<DashboardData | null>(preview ? PREVIEW_DASHBOARD : null);
  const [reports, setReports] = useState<AdminPostReport[]>(preview ? PREVIEW_REPORTS : []);
  const [loading, setLoading] = useState(!preview);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [busyReports, setBusyReports] = useState<Record<string, boolean>>({});
  const [exporting, setExporting] = useState(false);
  const requestRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);

  const load = useCallback(async (isRefresh = false) => {
    if (preview) {
      if (isRefresh) {
        setRefreshing(true);
        setTimeout(() => setRefreshing(false), 250);
      }
      return;
    }
    if (!session) return;
    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError('');
    try {
      const [nextDashboard, nextReports] = await Promise.all([
        adminLoadDashboard(session.token, controller.signal),
        adminLoadReports(session.token, controller.signal),
      ]);
      if (!mountedRef.current || controller.signal.aborted) return;
      setDashboard(nextDashboard);
      setReports(nextReports);
    } catch (reason) {
      if (!mountedRef.current || controller.signal.aborted) return;
      setError(adminErrorMessage(reason));
    } finally {
      if (mountedRef.current && requestRef.current === controller) {
        requestRef.current = null;
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [preview, session?.token]);

  useEffect(() => {
    if (preview || !session) return;
    mountedRef.current = true;
    void load();
    return () => {
      mountedRef.current = false;
      requestRef.current?.abort();
    };
  }, [load, preview, session]);

  const updateReport = async (report: AdminPostReport, status: AdminReportUpdateStatus) => {
    if (preview || !session) return;
    if (busyReports[report.id]) return;
    setBusyReports(current => ({ ...current, [report.id]: true }));
    setActionError('');
    try {
      const updated = await adminUpdateReport(session.token, report.id, status);
      setReports(current => current.map(item => item.id === updated.id ? updated : item));
      // Refresh the aggregate count after a server-confirmed moderation action.
      try {
        const latest = await adminLoadDashboard(session.token);
        setDashboard(latest);
      } catch {
        // The report's authoritative response is already reflected; aggregates can be refreshed manually.
      }
    } catch (reason) {
      setActionError(adminErrorMessage(reason));
    } finally {
      setBusyReports(current => {
        const next = { ...current };
        delete next[report.id];
        return next;
      });
    }
  };

  const exportPdf = async () => {
    if (!dashboard || exporting) return;
    setExporting(true);
    setActionError('');
    const rows = reports.map(report => `
      <article class="report">
        <div class="meta"><strong>${escapeHtml(report.status.toUpperCase())}</strong><span>${escapeHtml(formatDate(report.createdAt))}</span></div>
        <h3>${escapeHtml(report.reason)}</h3>
        <p><b>Post author:</b> ${escapeHtml(report.postAuthor)}</p>
        <p><b>Reported by:</b> ${escapeHtml(report.reporterUsername)}</p>
        <blockquote>${escapeHtml(report.postBody || 'No post content available.')}</blockquote>
      </article>`).join('');
    const html = `<!doctype html><html><head><meta charset="utf-8"><style>
      body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;color:#183b2c;padding:34px;line-height:1.5}
      h1{font-size:25px;margin:0 0 5px} .sub{color:#63796c;font-size:12px;margin-bottom:24px}
      h2{font-size:16px;border-bottom:1px solid #d8e5dc;padding-bottom:8px;margin-top:25px}
      .metrics{display:flex;flex-wrap:wrap;gap:10px}.metric{background:#f1f7f3;border-radius:8px;padding:12px 16px;min-width:120px}
      .metric span{display:block;color:#63796c;font-size:11px}.metric b{font-size:20px}
      .report{border:1px solid #d8e5dc;border-radius:10px;padding:15px;margin:12px 0;page-break-inside:avoid}
      .meta{display:flex;justify-content:space-between;color:#63796c;font-size:11px}.meta strong{color:#276b4a}
      h3{font-size:15px;margin:10px 0 5px}p{font-size:12px;margin:4px 0}
      blockquote{margin:10px 0 0;padding:10px 12px;background:#f6f8f6;border-left:3px solid #71a887;font-size:12px;white-space:pre-wrap}
      .empty{color:#63796c;font-size:13px}
    </style></head><body>
      <h1>JobConnect · Community overview</h1>
      <div class="sub">Exported ${escapeHtml(formatDate(new Date().toISOString()))} · Data last updated ${escapeHtml(formatDate(dashboard.asOf))}</div>
      <div class="metrics">
        <div class="metric"><span>Total members</span><b>${dashboard.totalMembers}</b></div>
        <div class="metric"><span>Active members</span><b>${dashboard.activeMembers}</b></div>
        <div class="metric"><span>Deactivated</span><b>${dashboard.deactivatedMembers}</b></div>
        <div class="metric"><span>Total posts</span><b>${dashboard.totalPosts}</b></div>
        <div class="metric"><span>Available jobs</span><b>${dashboard.availableJobs}</b></div>
        <div class="metric"><span>Unavailable jobs</span><b>${dashboard.unavailableJobs}</b></div>
        <div class="metric"><span>Pending reports</span><b>${dashboard.pendingReports}</b></div>
      </div>
      <h2>Community reports (${reports.length})</h2>
      ${rows || '<p class="empty">There are no submitted reports.</p>'}
    </body></html>`;
    try {
      if (Platform.OS === 'web') {
        await Print.printAsync({ html });
      } else {
        const file = await Print.printToFileAsync({ html });
        const canShare = await Sharing.isAvailableAsync();
        if (!canShare) throw new Error('PDF sharing is not available on this device.');
        await Sharing.shareAsync(file.uri, { mimeType: 'application/pdf', UTI: '.pdf', dialogTitle: 'Share JobConnect report' });
      }
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : 'Could not export the PDF. Please try again.');
    } finally {
      setExporting(false);
    }
  };

  const pendingCount = reports.filter(report => report.status === 'pending').length;
  const metrics = dashboard ? [
    { label: 'Total members', value: dashboard.totalMembers, note: 'Community accounts', icon: 'users' as const, tone: colors.primary },
    { label: 'Active members', value: dashboard.activeMembers, note: 'Currently active', icon: 'user-check' as const, tone: colors.accentForeground },
    { label: 'Community posts', value: dashboard.totalPosts, note: 'All published posts', icon: 'message-square' as const, tone: colors.foreground },
    { label: 'Available jobs', value: dashboard.availableJobs, note: `${dashboard.unavailableJobs} unavailable`, icon: 'briefcase' as const, tone: colors.accentForeground },
  ] : [];

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={[
        styles.page,
        { paddingTop: insets.top + (Platform.OS === 'web' ? 18 : 10), paddingBottom: Math.max(insets.bottom, Platform.OS === 'web' ? 34 : 18) + 24 },
        compact && styles.pageCompact,
      ]}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { void load(true); }} tintColor={colors.primary} colors={[colors.primary]} />}
      showsVerticalScrollIndicator={false}
      testID="admin-dashboard"
    >
      <View style={[styles.shell, compact && styles.shellCompact]}>
        <View style={styles.topbar}>
          <View style={styles.brandLockup}>
            <View style={[styles.brandMark, { backgroundColor: colors.primary }]}>
              <Feather name="shield" size={17} color={colors.primaryForeground} />
            </View>
            <View>
              <Text style={[styles.brand, { color: colors.foreground }]}>JobConnect</Text>
              <Text style={[styles.brandSub, { color: colors.mutedForeground }]}>COMMUNITY OPERATIONS</Text>
            </View>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={preview ? 'Exit admin dashboard preview' : 'Log out of admin dashboard'}
            onPress={onLogout}
            style={({ pressed }) => [styles.logout, { borderColor: colors.border, opacity: pressed ? 0.62 : 1 }]}
            testID="admin-dashboard-logout"
          >
            <Feather name="log-out" size={15} color={colors.mutedForeground} />
            {!compact && <Text style={[styles.logoutText, { color: colors.foreground }]}>{preview ? 'Exit preview' : 'Log out'}</Text>}
          </Pressable>
        </View>

        <View style={[styles.introRow, compact && styles.introCompact]}>
          <View style={styles.introCopy}>
            <Text style={[styles.eyebrow, { color: colors.primary }]}>ADMINISTRATION</Text>
            <Text accessibilityRole="header" style={[styles.title, { color: colors.foreground }]}>Community pulse</Text>
            <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>A clear view of the people, opportunities, and reports that need care.</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={exporting ? 'Preparing PDF' : 'Export dashboard and reports to PDF'}
            accessibilityState={{ disabled: !dashboard || exporting, busy: exporting }}
            disabled={!dashboard || exporting}
            onPress={() => { void exportPdf(); }}
            style={({ pressed }) => [
              styles.exportButton,
              { backgroundColor: colors.primary, opacity: !dashboard || exporting ? 0.55 : pressed ? 0.82 : 1 },
              compact && styles.exportButtonCompact,
            ]}
            testID="admin-export-pdf"
          >
            {exporting ? <ActivityIndicator size="small" color={colors.primaryForeground} /> : <Feather name="download" size={16} color={colors.primaryForeground} />}
            <Text style={[styles.exportLabel, { color: colors.primaryForeground }]}>{exporting ? 'Preparing…' : 'Export PDF'}</Text>
          </Pressable>
        </View>

        {preview ? (
          <View style={[styles.previewNotice, { backgroundColor: colors.secondary, borderColor: colors.border }]}>
            <Feather name="eye" size={16} color={colors.primary} />
            <Text style={[styles.previewNoticeText, { color: colors.foreground }]}>
              Design preview · sample data only · report actions are disabled
            </Text>
          </View>
        ) : null}

        {error ? (
          <View style={[styles.errorBox, { backgroundColor: colors.card, borderColor: colors.destructive }]}>
            <Feather name="alert-circle" size={18} color={colors.destructive} />
            <View style={styles.errorCopy}>
              <Text style={[styles.errorTitle, { color: colors.foreground }]}>Could not load community data</Text>
              <Text accessibilityLiveRegion="polite" style={[styles.errorText, { color: colors.mutedForeground }]}>{error}</Text>
            </View>
            <Pressable accessibilityRole="button" onPress={() => { void load(); }} style={styles.retryButton} testID="admin-retry">
              <Text style={[styles.retryLabel, { color: colors.primary }]}>Retry</Text>
            </Pressable>
          </View>
        ) : null}

        <View style={styles.sectionHeader}>
          <View>
            <Text style={[styles.sectionTitle, { color: colors.foreground }]}>At a glance</Text>
            <Text style={[styles.sectionHint, { color: colors.mutedForeground }]}>
              {dashboard ? `Updated ${formatDate(dashboard.asOf)}` : 'Live community totals'}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={refreshing ? 'Refreshing dashboard' : 'Refresh dashboard'}
            accessibilityState={{ busy: refreshing }}
            onPress={() => { void load(true); }}
            style={({ pressed }) => [styles.iconAction, { borderColor: colors.border, opacity: pressed ? 0.55 : 1 }]}
            testID="admin-refresh"
          >
            {refreshing ? <ActivityIndicator size="small" color={colors.primary} /> : <Feather name="refresh-cw" size={16} color={colors.primary} />}
          </Pressable>
        </View>

        {loading && !dashboard ? (
          <View style={[styles.metricGrid, compact && styles.metricGridCompact]}>
            {[0, 1, 2, 3].map(index => (
              <View key={index} style={[styles.metricSkeleton, { backgroundColor: colors.card, borderColor: colors.border }, compact && styles.metricSkeletonCompact]}>
                <View style={[styles.skeletonLine, { backgroundColor: colors.muted, width: 42 }]} />
                <View style={[styles.skeletonLine, { backgroundColor: colors.muted, width: 90, height: 27 }]} />
                <View style={[styles.skeletonLine, { backgroundColor: colors.muted, width: 115 }]} />
              </View>
            ))}
          </View>
        ) : dashboard ? (
          <>
            <View style={[styles.metricGrid, compact && styles.metricGridCompact]}>
              {metrics.map(metric => (
                <View key={metric.label} style={[styles.metricCard, { backgroundColor: colors.card, borderColor: colors.border }, compact && styles.metricCardCompact]}>
                  <View style={[styles.metricIcon, { backgroundColor: colors.secondary }]}>
                    <Feather name={metric.icon} size={16} color={metric.tone} />
                  </View>
                  <Text style={[styles.metricValue, { color: colors.foreground }]}>{metric.value.toLocaleString()}</Text>
                  <Text style={[styles.metricLabel, { color: colors.mutedForeground }]}>{metric.label}</Text>
                  <Text style={[styles.metricNote, { color: colors.mutedForeground }]}>{metric.note}</Text>
                </View>
              ))}
            </View>
            <View style={[styles.secondaryStats, { backgroundColor: colors.secondary, borderColor: colors.border }, compact && styles.secondaryStatsCompact]}>
              <View style={styles.secondaryStat}>
                <Text style={[styles.secondaryValue, { color: colors.foreground }]}>{dashboard.deactivatedMembers.toLocaleString()}</Text>
                <Text style={[styles.secondaryLabel, { color: colors.mutedForeground }]}>Deactivated members</Text>
              </View>
              <View style={[styles.statDivider, { backgroundColor: colors.border }]} />
              <View style={styles.secondaryStat}>
                <Text style={[styles.secondaryValue, { color: colors.foreground }]}>{dashboard.pendingReports.toLocaleString()}</Text>
                <Text style={[styles.secondaryLabel, { color: colors.mutedForeground }]}>Pending reports</Text>
              </View>
              <View style={[styles.statDivider, { backgroundColor: colors.border }]} />
              <View style={styles.secondaryStat}>
                <Text style={[styles.secondaryValue, { color: colors.foreground }]}>{dashboard.unavailableJobs.toLocaleString()}</Text>
                <Text style={[styles.secondaryLabel, { color: colors.mutedForeground }]}>Unavailable jobs</Text>
              </View>
            </View>
          </>
        ) : null}

        <View style={[styles.reportsSection, { borderTopColor: colors.border }]}>
          <View style={styles.sectionHeader}>
            <View style={styles.reportHeading}>
              <View>
                <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Submitted reports</Text>
                <Text style={[styles.sectionHint, { color: colors.mutedForeground }]}>Review concerns raised by the community.</Text>
              </View>
              <View style={[styles.countPill, { backgroundColor: colors.accent }]}>
                <Text style={[styles.countText, { color: colors.accentForeground }]}>{pendingCount} pending</Text>
              </View>
            </View>
          </View>
          {loading && reports.length === 0 && !error ? (
            <View style={[styles.reportSkeleton, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={[styles.skeletonLine, { backgroundColor: colors.muted, width: '32%' }]} />
              <View style={[styles.skeletonLine, { backgroundColor: colors.muted, width: '74%', height: 18 }]} />
              <View style={[styles.skeletonLine, { backgroundColor: colors.muted, width: '92%' }]} />
            </View>
          ) : reports.length ? reports.map(report => (
            <View key={report.id} style={[styles.reportCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={styles.reportTopline}>
                <View style={[styles.statusDot, { backgroundColor: report.status === 'pending' ? colors.primary : colors.mutedForeground }]} />
                <Text style={[styles.statusText, { color: report.status === 'pending' ? colors.primary : colors.mutedForeground }]}>
                  {report.status === 'pending' ? 'Needs review' : report.status === 'reviewed' ? 'Reviewed' : 'Dismissed'}
                </Text>
                <Text style={[styles.reportDate, { color: colors.mutedForeground }]}>{formatDate(report.createdAt)}</Text>
              </View>
              <Text style={[styles.reason, { color: colors.foreground }]}>{report.reason}</Text>
              <View style={styles.peopleLine}>
                <Feather name="user" size={13} color={colors.mutedForeground} />
                <Text style={[styles.peopleText, { color: colors.mutedForeground }]}>
                  Reported account <Text style={[styles.personName, { color: colors.foreground }]}>{report.reportedName} (@{report.reportedUsername})</Text>
                  {'  ·  '}Reported by <Text style={[styles.personName, { color: colors.foreground }]}>{report.reporterName} (@{report.reporterUsername})</Text>
                  {'  ·  '}{report.reportCount} total reports
                </Text>
              </View>
              <View style={[styles.postQuote, { backgroundColor: colors.muted, borderLeftColor: colors.primary }]}>
                <Text style={[styles.postLabel, { color: colors.mutedForeground }]}>REPORTED POST</Text>
                <Text style={[styles.postBody, { color: colors.foreground }]}>{report.postBody || 'No post content available.'}</Text>
              </View>
              {preview ? (
                <Text style={[styles.resolvedAt, { color: colors.mutedForeground }]}>Preview only — no changes will be saved.</Text>
              ) : report.status === 'pending' ? (
                <View style={[styles.reportActions, compact && styles.reportActionsCompact]}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Mark report from ${report.reporterUsername} as reviewed`}
                    accessibilityState={{ disabled: !!busyReports[report.id], busy: !!busyReports[report.id] }}
                    disabled={!!busyReports[report.id]}
                    onPress={() => { void updateReport(report, 'reviewed'); }}
                    style={({ pressed }) => [styles.reviewButton, { borderColor: colors.border, opacity: busyReports[report.id] ? 0.48 : pressed ? 0.62 : 1 }, compact && styles.actionButtonCompact]}
                    testID={`report-reviewed-${report.id}`}
                  >
                    {busyReports[report.id] ? <ActivityIndicator size="small" color={colors.primary} /> : <Feather name="check" size={15} color={colors.primary} />}
                    <Text style={[styles.actionLabel, { color: colors.primary }]}>Mark reviewed</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Dismiss report from ${report.reporterUsername}`}
                    accessibilityState={{ disabled: !!busyReports[report.id], busy: !!busyReports[report.id] }}
                    disabled={!!busyReports[report.id]}
                    onPress={() => { void updateReport(report, 'dismissed'); }}
                    style={({ pressed }) => [styles.dismissButton, { backgroundColor: colors.secondary, opacity: busyReports[report.id] ? 0.48 : pressed ? 0.68 : 1 }, compact && styles.actionButtonCompact]}
                    testID={`report-dismissed-${report.id}`}
                  >
                    <Feather name="archive" size={14} color={colors.secondaryForeground} />
                    <Text style={[styles.actionLabel, { color: colors.secondaryForeground }]}>Dismiss</Text>
                  </Pressable>
                </View>
              ) : report.reviewedAt ? (
                <Text style={[styles.resolvedAt, { color: colors.mutedForeground }]}>Updated {formatDate(report.reviewedAt)}</Text>
              ) : null}
            </View>
          )) : !error ? (
            <View style={[styles.emptyState, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={[styles.emptyIcon, { backgroundColor: colors.secondary }]}>
                <Feather name="check-circle" size={22} color={colors.primary} />
              </View>
              <Text style={[styles.emptyTitle, { color: colors.foreground }]}>No reports to review</Text>
              <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>When community members flag a post, it will appear here.</Text>
            </View>
          ) : null}
          {actionError ? (
            <View accessibilityLiveRegion="polite" style={[styles.actionError, { backgroundColor: colors.card, borderColor: colors.destructive }]}>
              <Feather name="alert-circle" size={15} color={colors.destructive} />
              <Text style={[styles.actionErrorText, { color: colors.destructive }]}>{actionError}</Text>
            </View>
          ) : null}
        </View>

        <View style={[styles.backupCard, { backgroundColor: colors.secondary, borderColor: colors.border }]}>
          <View style={[styles.backupIcon, { backgroundColor: colors.card }]}>
            <Feather name="database" size={17} color={colors.primary} />
          </View>
          <View style={styles.backupCopy}>
            <Text style={[styles.backupTitle, { color: colors.foreground }]}>Database backups</Text>
            <Text style={[styles.backupText, { color: colors.mutedForeground }]}>
              Manual backups download a copy of the local PostgreSQL database. Automatic cloud backups are not configured in this VS Code copy.
            </Text>
            <Text style={[styles.backupSteps, { color: colors.foreground }]}>To enable: Database tool → Settings → Advanced → Scheduled backups.</Text>
          </View>
        </View>
        <Text style={[styles.footer, { color: colors.mutedForeground }]}>
          {preview ? 'Sample dashboard preview' : `Signed in as ${session?.email ?? ''}`}
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, paddingHorizontal: 32, alignItems: 'center' },
  pageCompact: { paddingHorizontal: 16 },
  shell: { width: '100%', maxWidth: 1020 },
  shellCompact: { maxWidth: 560 },
  topbar: { minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brandLockup: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  brandMark: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  brand: { fontFamily: 'Inter_700Bold', fontSize: 16, letterSpacing: -0.45 },
  brandSub: { fontFamily: 'Inter_600SemiBold', fontSize: 8, letterSpacing: 1.05, marginTop: 2 },
  logout: { minHeight: 38, paddingHorizontal: 11, borderWidth: 1, borderRadius: 12, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
  logoutText: { fontFamily: 'Inter_600SemiBold', fontSize: 12 },
  introRow: { marginTop: 37, marginBottom: 30, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 20 },
  introCompact: { marginTop: 28, flexDirection: 'column', alignItems: 'stretch', gap: 18 },
  introCopy: { flex: 1 },
  eyebrow: { fontFamily: 'Inter_700Bold', fontSize: 10, letterSpacing: 1.6, marginBottom: 7 },
  title: { fontFamily: 'Inter_700Bold', fontSize: 31, letterSpacing: -1.1, lineHeight: 38 },
  subtitle: { fontFamily: 'Inter_400Regular', fontSize: 13, lineHeight: 20, marginTop: 6, maxWidth: 490 },
  exportButton: { height: 44, paddingHorizontal: 16, borderRadius: 13, flexDirection: 'row', gap: 9, alignItems: 'center', justifyContent: 'center' },
  exportButtonCompact: { alignSelf: 'flex-start' },
  exportLabel: { fontFamily: 'Inter_600SemiBold', fontSize: 13 },
  errorBox: { borderWidth: 1, borderRadius: 14, padding: 13, flexDirection: 'row', alignItems: 'center', gap: 11, marginBottom: 22 },
  errorCopy: { flex: 1, gap: 3 },
  errorTitle: { fontFamily: 'Inter_600SemiBold', fontSize: 13 },
  errorText: { fontFamily: 'Inter_400Regular', fontSize: 12, lineHeight: 17 },
  retryButton: { padding: 8 },
  retryLabel: { fontFamily: 'Inter_700Bold', fontSize: 12 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 13 },
  sectionTitle: { fontFamily: 'Inter_700Bold', fontSize: 17, letterSpacing: -0.35 },
  sectionHint: { fontFamily: 'Inter_400Regular', fontSize: 11, marginTop: 4, lineHeight: 16 },
  iconAction: { width: 38, height: 38, borderWidth: 1, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  metricGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  metricGridCompact: { gap: 9 },
  metricCard: { flexGrow: 1, flexBasis: '22%', minWidth: 155, minHeight: 145, borderRadius: 17, borderWidth: 1, padding: 16 },
  metricCardCompact: { flexBasis: '46%', minWidth: 0, minHeight: 133, padding: 13 },
  metricIcon: { width: 31, height: 31, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginBottom: 11 },
  metricValue: { fontFamily: 'Inter_700Bold', fontSize: 26, letterSpacing: -0.9 },
  metricLabel: { fontFamily: 'Inter_600SemiBold', fontSize: 12, marginTop: 2 },
  metricNote: { fontFamily: 'Inter_400Regular', fontSize: 10, marginTop: 6 },
  metricSkeleton: { flexGrow: 1, flexBasis: '22%', minWidth: 155, minHeight: 145, borderRadius: 17, borderWidth: 1, padding: 16, justifyContent: 'space-between' },
  metricSkeletonCompact: { flexBasis: '46%', minWidth: 0, minHeight: 133, padding: 13 },
  skeletonLine: { height: 10, borderRadius: 5 },
  secondaryStats: { marginTop: 12, borderWidth: 1, borderRadius: 15, paddingVertical: 15, paddingHorizontal: 19, flexDirection: 'row', alignItems: 'center' },
  secondaryStatsCompact: { paddingHorizontal: 11, paddingVertical: 13 },
  secondaryStat: { flex: 1, alignItems: 'center', gap: 4 },
  secondaryValue: { fontFamily: 'Inter_700Bold', fontSize: 17, letterSpacing: -0.3 },
  secondaryLabel: { fontFamily: 'Inter_500Medium', fontSize: 10, textAlign: 'center' },
  statDivider: { width: 1, height: 31, marginHorizontal: 8 },
  reportsSection: { borderTopWidth: 1, marginTop: 31, paddingTop: 26 },
  reportHeading: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  countPill: { borderRadius: 20, paddingHorizontal: 10, paddingVertical: 6 },
  countText: { fontFamily: 'Inter_600SemiBold', fontSize: 10 },
  reportCard: { borderWidth: 1, borderRadius: 17, padding: 17, marginBottom: 11 },
  reportTopline: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  statusDot: { width: 7, height: 7, borderRadius: 4 },
  statusText: { fontFamily: 'Inter_700Bold', fontSize: 10, letterSpacing: 0.25 },
  reportDate: { fontFamily: 'Inter_400Regular', fontSize: 10, marginLeft: 'auto' },
  reason: { fontFamily: 'Inter_700Bold', fontSize: 16, lineHeight: 22, marginTop: 12 },
  peopleLine: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 7 },
  peopleText: { flex: 1, fontFamily: 'Inter_400Regular', fontSize: 11, lineHeight: 17 },
  personName: { fontFamily: 'Inter_600SemiBold' },
  postQuote: { borderLeftWidth: 2, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10, marginTop: 14 },
  postLabel: { fontFamily: 'Inter_700Bold', fontSize: 8, letterSpacing: 1.2, marginBottom: 5 },
  postBody: { fontFamily: 'Inter_400Regular', fontSize: 12, lineHeight: 18 },
  reportActions: { flexDirection: 'row', gap: 8, justifyContent: 'flex-end', marginTop: 14 },
  reportActionsCompact: { justifyContent: 'flex-start' },
  reviewButton: { minHeight: 38, paddingHorizontal: 12, borderWidth: 1, borderRadius: 11, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  dismissButton: { minHeight: 38, paddingHorizontal: 12, borderRadius: 11, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  actionButtonCompact: { flex: 1, paddingHorizontal: 8 },
  actionLabel: { fontFamily: 'Inter_600SemiBold', fontSize: 11 },
  resolvedAt: { fontFamily: 'Inter_400Regular', fontSize: 10, marginTop: 12 },
  reportSkeleton: { borderWidth: 1, borderRadius: 17, padding: 17, minHeight: 140, justifyContent: 'space-between' },
  emptyState: { borderWidth: 1, borderRadius: 17, alignItems: 'center', paddingHorizontal: 24, paddingVertical: 28 },
  emptyIcon: { width: 44, height: 44, borderRadius: 15, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  emptyTitle: { fontFamily: 'Inter_700Bold', fontSize: 14 },
  emptyText: { fontFamily: 'Inter_400Regular', fontSize: 11, lineHeight: 17, textAlign: 'center', marginTop: 5, maxWidth: 280 },
  actionError: { borderWidth: 1, borderRadius: 11, padding: 10, flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  actionErrorText: { flex: 1, fontFamily: 'Inter_500Medium', fontSize: 11, lineHeight: 16 },
  backupCard: { borderWidth: 1, borderRadius: 16, padding: 15, marginTop: 28, flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  backupIcon: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  backupCopy: { flex: 1, gap: 5 },
  backupTitle: { fontFamily: 'Inter_700Bold', fontSize: 13 },
  backupText: { fontFamily: 'Inter_400Regular', fontSize: 11, lineHeight: 17 },
  backupSteps: { fontFamily: 'Inter_600SemiBold', fontSize: 11, lineHeight: 17, marginTop: 2 },
  footer: { fontFamily: 'Inter_400Regular', fontSize: 10, textAlign: 'center', marginTop: 17 },
  previewNotice: { minHeight: 46, borderWidth: 1, borderRadius: 13, paddingHorizontal: 13, flexDirection: 'row', alignItems: 'center', gap: 9, marginTop: 22 },
  previewNoticeText: { flex: 1, fontFamily: 'Inter_500Medium', fontSize: 12, lineHeight: 18 },
});
