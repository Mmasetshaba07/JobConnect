import { Feather } from '@expo/vector-icons';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { File, Paths } from 'expo-file-system';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '@/hooks/useColors';
import { adminErrorMessage, adminLoadDashboard, adminLoadReports, type AdminDashboard as DashboardData, type AdminPostReport, type AdminSession } from '@/lib/adminApi';
import { listAdminJobPosts, type AdminJobPost } from '@workspace/api-client-react';

type Props = { session: AdminSession | null; preview?: boolean; onLogout: () => void };
const trainingDashboard: DashboardData = {
  totalMembers: 4, activeMembers: 3, deactivatedMembers: 1, deletedMembers: 0,
  totalPosts: 3, availableJobs: 2, unavailableJobs: 1, pendingReports: 3,
  asOf: new Date().toISOString(),
};
const trainingPosts: AdminJobPost[] = [
  { id: 'training-a', name: 'Lerato K.', username: 'lerato_k', email: 'lerato@example.com', body: 'Need help preparing a small garden twice a month. Experience with planting is helpful but not required.', available: true, createdAt: '2026-11-02T08:30:00.000Z' },
  { id: 'training-b', name: 'Mpho N.', username: 'mpho_n', email: 'mpho@example.com', body: 'I am looking for someone nearby who can help with a few local errands this afternoon.', available: true, createdAt: '2026-11-01T08:00:00.000Z' },
  { id: 'training-c', name: 'Nomsa D.', username: 'nomsa_d', email: 'nomsa@example.com', body: 'Help customers at a Soweto market stall, arrange stock and assist with payments. All workers have now been found, so applications are closed.', available: false, createdAt: '2026-10-12T08:00:00.000Z' },
  { id: 'training-d', name: 'Thando M.', username: 'thando_m', email: 'thando@example.com', body: 'Looking for a reliable person to help with guest check-in and setup at a local community event.', available: true, createdAt: '2026-11-02T09:00:00.000Z' },
];
const trainingReports: AdminPostReport[] = [
  { id: 'training-report-a', postId: 'training-a', postBody: trainingPosts[0].body, postAuthor: 'Lerato K.', reporterUsername: 'ayanda_m', reporterName: 'Ayanda M.', reportedUsername: 'lerato_k', reportedName: 'Lerato K.', reportCount: 2, reason: 'The post may be misleading about the work schedule.', status: 'pending', createdAt: '2026-11-03T10:15:00.000Z', reviewedAt: null },
  { id: 'training-report-b', postId: 'training-b', postBody: trainingPosts[1].body, postAuthor: 'Mpho N.', reporterUsername: 'sibusiso_p', reporterName: 'Sibusiso P.', reportedUsername: 'mpho_n', reportedName: 'Mpho N.', reportCount: 1, reason: 'Possible duplicate job post.', status: 'pending', createdAt: '2026-11-02T14:40:00.000Z', reviewedAt: null },
  { id: 'training-report-c', postId: 'training-c', postBody: trainingPosts[2].body, postAuthor: 'Nomsa D.', reporterUsername: 'zanele_t', reporterName: 'Zanele T.', reportedUsername: 'nomsa_d', reportedName: 'Nomsa D.', reportCount: 3, reason: 'The post appears to be outdated because the role is filled.', status: 'pending', createdAt: '2026-11-01T09:05:00.000Z', reviewedAt: null },
];
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);
const dateTimeLabel = (value: string) => new Intl.DateTimeFormat(undefined, {
  year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
}).format(new Date(value));

function Pie({ available, unavailable, colorAvailable, colorUnavailable, muted }: { available: number; unavailable: number; colorAvailable: string; colorUnavailable: string; muted: string }) {
  const total = available + unavailable;
  const point = (angle: number) => ({ x: 70 + 58 * Math.cos(angle), y: 70 + 58 * Math.sin(angle) });
  const slice = (value: number, start: number) => {
    if (!value || !total) return '';
    const end = start + (value / total) * Math.PI * 2;
    const a = point(start), b = point(end);
    return `M70 70 L${a.x} ${a.y} A58 58 0 ${end - start > Math.PI ? 1 : 0} 1 ${b.x} ${b.y} Z`;
  };
  if (!total) return <Svg width={150} height={140}><Circle cx={70} cy={70} r={58} fill={muted} /></Svg>;
  if (!unavailable) return <Svg width={150} height={140}><Circle cx={70} cy={70} r={58} fill={colorAvailable} /></Svg>;
  if (!available) return <Svg width={150} height={140}><Circle cx={70} cy={70} r={58} fill={colorUnavailable} /></Svg>;
  return <Svg width={150} height={140}><Path d={slice(available, -Math.PI / 2)} fill={colorAvailable} /><Path d={slice(unavailable, -Math.PI / 2 + available / total * Math.PI * 2)} fill={colorUnavailable} /></Svg>;
}

export default function AdminOperationsDashboard({ session, preview = false, onLogout }: Props) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const compact = width < 700;
  const [dashboard, setDashboard] = useState<DashboardData | null>(preview ? trainingDashboard : null);
  const [jobs, setJobs] = useState<AdminJobPost[]>(preview ? trainingPosts.filter(job => job.id !== 'training-c') : []);
  const [reports, setReports] = useState<AdminPostReport[]>(preview ? trainingReports : []);
  const [loading, setLoading] = useState(!preview);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const refresh = useCallback(async (silent = false) => {
    if (preview || !session) return;
    if (!silent) setLoading(true);
    setError('');
    try {
      const [metrics, posts, reportRows] = await Promise.all([
        adminLoadDashboard(session.token),
        listAdminJobPosts({ headers: { Authorization: `Bearer ${session.token}` }, cache: 'no-store' }),
        adminLoadReports(session.token),
      ]);
      setDashboard(metrics);
      setJobs(posts);
      setReports(reportRows);
    } catch (reason) { setError(adminErrorMessage(reason)); }
    finally { if (!silent) setLoading(false); }
  }, [preview, session]);
  useEffect(() => {
    if (preview) return;
    void refresh();
    const timer = setInterval(() => void refresh(true), 30_000);
    return () => clearInterval(timer);
  }, [preview, refresh]);

  const exportPdf = async () => {
    if (!dashboard || busy) return;
    setBusy('pdf'); setError('');
    const jobRows = jobs.map(job => `<tr><td>${escapeHtml(job.name)}</td><td>@${escapeHtml(job.username)}</td><td>${escapeHtml(job.email || '—')}</td><td>${escapeHtml(job.body)}</td><td>${job.available ? 'Available' : 'Unavailable'}</td><td>${escapeHtml(dateTimeLabel(job.createdAt))}</td></tr>`).join('');
    const reportRows = reports.map(report => `<tr><td>${escapeHtml(report.reporterName)} (@${escapeHtml(report.reporterUsername)})</td><td>${escapeHtml(report.reportedName)} (@${escapeHtml(report.reportedUsername)})${report.reportCount > 2 ? '<br><strong>BANNED</strong>' : ''}</td><td>${report.reportCount}</td><td>${escapeHtml(report.reason)}</td><td>${escapeHtml(report.status)}</td><td>${escapeHtml(dateTimeLabel(report.createdAt))}</td></tr>`).join('');
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>JobConnect admin report</title><style>@page{size:landscape;margin:14mm}body{font-family:Arial,sans-serif;color:#183b2c}h1{font-size:22px;margin-bottom:4px}h2{font-size:16px;margin:26px 0 8px}p{color:#607368;font-size:11px}table{border-collapse:collapse;width:100%;font-size:9px;table-layout:fixed}th,td{text-align:left;padding:7px 6px;border:1px solid #dce6df;vertical-align:top;overflow-wrap:anywhere}th{background:#edf5ef}thead{display:table-header-group}tr{page-break-inside:avoid}section{page-break-inside:auto}.jobs td:nth-child(4){width:30%}.reports td:nth-child(4){width:28%}</style></head><body><h1>JobConnect admin report</h1><p>Exported ${escapeHtml(new Date().toLocaleString())} · ${jobs.length} job posts · ${reports.length} reports</p><section><h2>Job Posted List (${jobs.length})</h2><table class="jobs"><thead><tr><th>Name</th><th>Username</th><th>Email</th><th>Post</th><th>Availability</th><th>Date &amp; Time</th></tr></thead><tbody>${jobRows || '<tr><td colspan="6">No job posts found.</td></tr>'}</tbody></table></section><section><h2>Report List (${reports.length})</h2><table class="reports"><thead><tr><th>Reported by</th><th>Reported account</th><th>Times reported</th><th>Reason</th><th>Status</th><th>Date &amp; Time</th></tr></thead><tbody>${reportRows || '<tr><td colspan="6">No reports submitted.</td></tr>'}</tbody></table></section></body></html>`;
    try {
      if (Platform.OS === 'web') {
        const reportWindow = window.open('', '_blank');
        if (!reportWindow) throw new Error('Allow pop-ups to export the admin report as PDF.');
        reportWindow.onload = () => {
          reportWindow.focus();
          reportWindow.print();
        };
        reportWindow.document.open();
        reportWindow.document.write(html);
        reportWindow.document.close();
      } else {
        const file = await Print.printToFileAsync({ html });
        if (!(await Sharing.isAvailableAsync())) throw new Error('PDF sharing is not available on this device.');
        await Sharing.shareAsync(file.uri, { mimeType: 'application/pdf', dialogTitle: 'Share JobConnect admin report PDF' });
      }
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not export the PDF.'); }
    finally { setBusy(''); }
  };

  const exportExcel = async () => {
    if (!dashboard || busy) return;
    setBusy('excel'); setError('');
    const csvCell = (value: unknown) => `"${String(value ?? '').replace(/"/g, '""')}"`;
    const lines = [
      ['Job Posted List'], ['Name','Username','Email','Post','Availability','Date & Time'],
      ...jobs.map(job => [job.name, `@${job.username}`, job.email || '', job.body, job.available ? 'Available' : 'Unavailable', dateTimeLabel(job.createdAt)]),
      [], ['Report List'], ['Reported by','Reported account','Account status','Times reported','Reason','Status','Date & Time'],
      ...reports.map(report => [ `${report.reporterName} (@${report.reporterUsername})`, `${report.reportedName} (@${report.reportedUsername})`, report.reportCount > 2 ? 'Banned' : 'Active', report.reportCount, report.reason, report.status, dateTimeLabel(report.createdAt) ]),
    ].map(row => row.map(csvCell).join(',')).join('\r\n');
    const filename = `jobconnect-admin-report-${new Date().toISOString().slice(0,10)}.csv`;
    try {
      if (Platform.OS === 'web') {
        const url = URL.createObjectURL(new Blob([`\uFEFF${lines}`], { type: 'text/csv;charset=utf-8' }));
        const link = document.createElement('a'); link.href = url; link.download = filename; link.click(); URL.revokeObjectURL(url);
      } else {
        const file = new File(Paths.cache, filename); file.write(`\uFEFF${lines}`);
        if (!(await Sharing.isAvailableAsync())) throw new Error('File sharing is not available on this device.');
        await Sharing.shareAsync(file.uri, { mimeType: 'text/csv', dialogTitle: 'Share JobConnect Excel report' });
      }
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not export the Excel report.'); }
    finally { setBusy(''); }
  };

  const runBackup = async () => {
    if (!session || busy) return;
    setBusy('backup'); setError(''); setNotice('');
    try {
      const apiUrl = (process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:8080').replace(/\/+$/, '');
      const response = await fetch(`${apiUrl}/api/admin/backup`, { headers: { Authorization: `Bearer ${session.token}` }, cache: 'no-store' });
      if (!response.ok) throw new Error('The database backup could not be created. Try again later.');
      const name = `jobconnect-backup-${new Date().toISOString().replace(/[:.]/g, '-')}.dump`;
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (Platform.OS === 'web') {
        const url = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' }));
        const link = document.createElement('a'); link.href = url; link.download = name; link.click(); URL.revokeObjectURL(url);
      } else {
        const file = new File(Paths.cache, name);
        file.write(bytes);
        if (!(await Sharing.isAvailableAsync())) throw new Error('File sharing is not available on this device.');
        await Sharing.shareAsync(file.uri, { mimeType: 'application/octet-stream', dialogTitle: 'Save JobConnect backup' });
      }
      setNotice('Database backup created. Save the downloaded file somewhere secure.');
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not create the database backup.'); }
    finally { setBusy(''); }
  };

  const metricCards = [
    ['TOTAL MEMBERS', dashboard?.totalMembers ?? '—'],
    ['ACTIVE MEMBERS', dashboard?.activeMembers ?? '—'],
    ['DEACTIVATED ACCOUNTS', dashboard?.deactivatedMembers ?? '—'],
    ['DELETED ACCOUNTS', dashboard?.deletedMembers ?? '—'],
    ['TOTAL POSTS', dashboard?.totalPosts ?? '—'],
    ['JOB POSTED LIST', jobs.length],
    ['AVAILABLE JOB POSTS', dashboard?.availableJobs ?? '—'],
    ['UNAVAILABLE JOB POSTS', dashboard?.unavailableJobs ?? '—'],
  ];
  return <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={[s.page, { paddingTop: insets.top + 18, paddingBottom: insets.bottom + 30 }]}>
    <View style={s.shell}>
      <View style={s.topbar}><View style={s.brand}><View style={[s.mark,{backgroundColor:colors.primary}]}><Feather name="grid" size={17} color={colors.primaryForeground}/></View><View><Text style={[s.brandName,{color:colors.foreground}]}>JobConnect</Text><Text style={[s.mini,{color:colors.mutedForeground}]}>ADMIN DASHBOARD</Text></View></View>
        {!preview && <Pressable onPress={onLogout} style={[s.outline,{borderColor:colors.border}]}><Feather name="log-out" size={15} color={colors.foreground}/><Text style={[s.buttonText,{color:colors.foreground}]}>Log out</Text></Pressable>}
      </View>
      <Text style={[s.welcome,{color:colors.foreground}]}>Welcome Back, Admin</Text><Text style={[s.heading,{color:colors.foreground}]}>Admin Overview</Text>
      {preview && <Text style={[s.notice,{color:colors.primary}]}>Training examples only · live records appear after admin sign-in</Text>}
      <View style={[s.metrics,compact&&s.compact]}>{metricCards.map(([label,value])=><View key={label} style={[s.metric,{backgroundColor:colors.card,borderColor:colors.border}]}><Text style={[s.metricLabel,{color:colors.mutedForeground}]}>{label}</Text><Text style={[s.metricValue,{color:colors.foreground}]}>{value}</Text></View>)}</View>
      <View style={[s.chartCard,{backgroundColor:colors.card,borderColor:colors.border}]}>
        <View style={{flex:1}}><Text style={[s.section,{color:colors.foreground}]}>Job availability</Text><Text style={[s.mini,{color:colors.mutedForeground}]}>Available vs. unavailable posts</Text>
          <View style={s.legend}><View style={[s.dot,{backgroundColor:colors.primary}]}/><Text style={[s.legendText,{color:colors.foreground}]}>Available · {dashboard?.availableJobs ?? 0}</Text></View>
          <View style={s.legend}><View style={[s.dot,{backgroundColor:colors.destructive}]}/><Text style={[s.legendText,{color:colors.foreground}]}>Unavailable · {dashboard?.unavailableJobs ?? 0}</Text></View>
        </View><Pie available={dashboard?.availableJobs??0} unavailable={dashboard?.unavailableJobs??0} colorAvailable={colors.primary} colorUnavailable={colors.destructive} muted={colors.muted}/>
      </View>
      <View style={s.sectionRow}><View><Text style={[s.section,{color:colors.foreground}]}>Job Posted List</Text></View>
        <Pressable disabled={loading||!!busy} onPress={()=>void refresh()} style={[s.iconButton,{borderColor:colors.border}]}><Feather name="refresh-cw" size={16} color={colors.primary}/></Pressable>
      </View>
      {error ? <Text style={[s.error,{color:colors.destructive}]}>{error}</Text> : null}
      {notice ? <Text style={[s.notice,{color:colors.primary}]}>{notice}</Text> : null}
      {loading ? <ActivityIndicator color={colors.primary} style={{margin:24}}/> :
        <ScrollView horizontal showsHorizontalScrollIndicator><View style={[s.table,{borderColor:colors.border}]}>
          <View style={[s.tableRow,s.tableHead,{backgroundColor:colors.secondary}]}>{['Name','Username','Email','Post','Available or Unavailable','Date & Time'].map(x=><Text key={x} style={[s.cell,x==='Post'&&s.postCell,x==='Date & Time'&&s.dateCell,s.headerCell,{color:colors.foreground}]}>{x}</Text>)}</View>
          {jobs.length ? jobs.map(job=><View key={job.id} style={[s.tableRow,{borderTopColor:colors.border}]}><Text style={[s.cell,{color:colors.foreground}]}>{job.name}</Text><Text style={[s.cell,{color:colors.foreground}]}>@{job.username}</Text><Text style={[s.cell,{color:colors.foreground}]}>{job.email||'—'}</Text><Text style={[s.cell,s.postCell,{color:colors.foreground}]} numberOfLines={3}>{job.body}</Text><Text style={[s.cell,{color:job.available?colors.primary:colors.destructive}]}>{job.available?'Available':'Unavailable'}</Text><Text style={[s.cell,s.dateCell,{color:colors.foreground}]}>{dateTimeLabel(job.createdAt)}</Text></View>) : <Text style={[s.empty,{color:colors.mutedForeground}]}>{preview?'Live job posts appear after admin sign-in.':'No job posts yet.'}</Text>}
        </View></ScrollView>}
      <View style={[s.sectionRow,{marginTop:22}]}><View><Text style={[s.section,{color:colors.foreground}]}>Report List</Text></View></View>
      {loading ? <ActivityIndicator color={colors.primary} style={{margin:20}}/> :
        <ScrollView horizontal showsHorizontalScrollIndicator><View style={[s.table,{minWidth:1240,borderColor:colors.border}]}>
          <View style={[s.tableRow,s.tableHead,{backgroundColor:colors.secondary}]}>{['Reported by','Reported account','Account status','Times reported','Reason','Status','Date & Time'].map(x=><Text key={x} style={[s.cell,x==='Reason'&&s.postCell,x==='Date & Time'&&s.dateCell,s.headerCell,{color:colors.foreground}]}>{x}</Text>)}</View>
          {reports.length ? reports.map(report=><View key={report.id} style={[s.tableRow,{borderTopColor:colors.border}]}>
            <Text style={[s.cell,{color:colors.foreground}]}>{report.reporterName}{'\n'}@{report.reporterUsername}</Text>
            <Text style={[s.cell,{color:colors.foreground}]}>{report.reportedName}{'\n'}@{report.reportedUsername}</Text>
            <Text style={[s.cell,{color:report.reportCount>2?colors.destructive:colors.primary}]}>{report.reportCount>2?'Banned':'Active'}</Text>
            <Text style={[s.cell,{color:colors.foreground}]}>{report.reportCount}</Text>
            <Text style={[s.cell,s.postCell,{color:colors.foreground}]}>{report.reason}</Text>
            <Text style={[s.cell,{color:colors.foreground}]}>{report.status}</Text>
            <Text style={[s.cell,s.dateCell,{color:colors.foreground}]}>{dateTimeLabel(report.createdAt)}</Text>
          </View>) : <Text style={[s.empty,{color:colors.mutedForeground}]}>{preview?'Submitted reports appear after admin sign-in.':'No reports submitted yet.'}</Text>}
        </View></ScrollView>}
      <View style={[s.sectionRow,s.actionsHeader]}><View><Text style={[s.section,{color:colors.foreground}]}>BackUp</Text></View></View>
      <View style={[s.actionCard,{backgroundColor:colors.card,borderColor:colors.border}]}>
        <Text style={[s.body,{color:colors.mutedForeground}]}>Manual backups download the local PostgreSQL database. Automatic cloud backups are not configured in this VS Code copy.</Text>
        <Pressable disabled={preview||!!busy} onPress={()=>void runBackup()} style={[s.primaryButton,{backgroundColor:colors.primary,opacity:preview||busy?0.55:1}]}><Feather name="database" size={16} color={colors.primaryForeground}/><Text style={[s.buttonText,{color:colors.primaryForeground}]}>{busy==='backup'?'Creating backup…':preview?'Sign in to back up':'BackUp'}</Text></Pressable>
        {preview ? <Text style={[s.mini,{color:colors.mutedForeground}]}>Sign in to create a database backup.</Text> : null}
      </View>
      <View style={[s.sectionRow,s.actionsHeader]}><View><Text style={[s.section,{color:colors.foreground}]}>Reports</Text></View>
        <View style={{flexDirection:'row',gap:8,flexWrap:'wrap'}}><Pressable disabled={!dashboard||!!busy} onPress={()=>void exportPdf()} style={[s.primaryButton,{backgroundColor:colors.primary,opacity:!dashboard||busy?0.55:1}]}><Feather name="file-text" size={16} color={colors.primaryForeground}/><Text style={[s.buttonText,{color:colors.primaryForeground}]}>{busy==='pdf'?'Preparing…':'Export PDF'}</Text></Pressable><Pressable disabled={!dashboard||!!busy} onPress={()=>void exportExcel()} style={[s.outline,{borderColor:colors.border,opacity:!dashboard||busy?0.55:1}]}><Feather name="download" size={16} color={colors.primary}/><Text style={[s.buttonText,{color:colors.foreground}]}>{busy==='excel'?'Preparing…':'Excel CSV'}</Text></Pressable></View>
      </View>
      <Pressable
        accessibilityLabel={preview ? 'Exit preview' : 'Log Out'}
        accessibilityRole="button"
        onPress={onLogout}
        style={({ pressed }) => [s.logoutRow, { backgroundColor: colors.card, borderColor: colors.border, opacity: pressed ? 0.7 : 1 }]}
        testID="admin-logout-after-reports"
      >
        <View style={s.logoutLeft}>
          <Feather name={preview ? 'arrow-left' : 'log-out'} size={18} color={preview ? colors.mutedForeground : colors.destructive} />
          <Text style={[s.logoutLabel, { color: preview ? colors.foreground : colors.destructive }]}>{preview ? 'Exit preview' : 'Log Out'}</Text>
        </View>
      </Pressable>
    </View>
  </ScrollView>;
}

const s=StyleSheet.create({
  page:{flexGrow:1,paddingHorizontal:16,alignItems:'center'},shell:{width:'100%',maxWidth:1080},topbar:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',minHeight:48},brand:{flexDirection:'row',alignItems:'center',gap:9},mark:{width:34,height:34,borderRadius:10,alignItems:'center',justifyContent:'center'},brandName:{fontFamily:'Inter_700Bold',fontSize:16},mini:{fontFamily:'Inter_400Regular',fontSize:11,marginTop:3},outline:{minHeight:38,borderWidth:1,borderRadius:12,paddingHorizontal:10,flexDirection:'row',alignItems:'center',gap:7},buttonText:{fontFamily:'Inter_600SemiBold',fontSize:13},welcome:{fontFamily:'Inter_600SemiBold',fontSize:20,marginTop:24,textAlign:'center'},heading:{fontFamily:'Inter_700Bold',fontSize:25,textAlign:'center',marginTop:4,marginBottom:18},notice:{fontFamily:'Inter_600SemiBold',fontSize:12,marginVertical:8},metrics:{flexDirection:'row',flexWrap:'wrap',gap:10,justifyContent:'center'},compact:{justifyContent:'space-between'},metric:{flexGrow:1,minWidth:145,borderWidth:1,borderRadius:14,padding:14},metricLabel:{fontFamily:'Inter_600SemiBold',fontSize:10,letterSpacing:.5},metricValue:{fontFamily:'Inter_700Bold',fontSize:24,marginTop:8},chartCard:{borderWidth:1,borderRadius:16,padding:16,marginTop:16,flexDirection:'row',alignItems:'center',justifyContent:'space-between'},section:{fontFamily:'Inter_700Bold',fontSize:17},legend:{flexDirection:'row',alignItems:'center',gap:8,marginTop:12},dot:{width:9,height:9,borderRadius:5},legendText:{fontFamily:'Inter_500Medium',fontSize:12},sectionRow:{marginTop:24,marginBottom:10,flexDirection:'row',alignItems:'center',justifyContent:'space-between'},iconButton:{height:38,width:40,borderWidth:1,borderRadius:12,alignItems:'center',justifyContent:'center'},table:{minWidth:1060,borderWidth:1,borderRadius:14,overflow:'hidden'},tableRow:{flexDirection:'row',minHeight:48,alignItems:'center',borderTopWidth:1},tableHead:{borderTopWidth:0},cell:{width:150,paddingHorizontal:12,fontFamily:'Inter_400Regular',fontSize:12},postCell:{width:280},dateCell:{width:190},headerCell:{fontFamily:'Inter_700Bold',fontSize:11},empty:{padding:18,fontFamily:'Inter_400Regular',fontSize:13},actionsHeader:{marginTop:24},actionCard:{borderWidth:1,borderRadius:14,padding:14,gap:12},body:{fontFamily:'Inter_400Regular',fontSize:12,lineHeight:18},primaryButton:{minHeight:42,borderRadius:12,paddingHorizontal:13,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:7,alignSelf:'flex-start'},error:{fontFamily:'Inter_500Medium',fontSize:12,marginVertical:8},logoutRow:{minHeight:56,borderRadius:17,borderWidth:1,paddingHorizontal:16,flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginTop:14},logoutLeft:{flexDirection:'row',alignItems:'center',gap:12},logoutLabel:{fontFamily:'Inter_500Medium',fontSize:14}
});
