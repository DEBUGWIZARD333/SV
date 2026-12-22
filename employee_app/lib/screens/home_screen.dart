import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import '../services/api_service.dart';
import 'history_screen.dart';

class HomeScreen extends StatefulWidget {
  final Map<String, dynamic> user;
  final VoidCallback onLogout;
  const HomeScreen({super.key, required this.user, required this.onLogout});

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  Map<String, dynamic>? _attendance;
  String _workDate = '';
  bool _loading = true;
  bool _busy = false;
  String? _error;
  final _reasonCtrl = TextEditingController();

  @override
  void initState() {
    super.initState();
    _loadToday();
  }

  Future<void> _loadToday() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final res = await ApiService.getToday();
      setState(() {
        _workDate = (res['workDate'] ?? '') as String;
        _attendance = res['attendance'] as Map<String, dynamic>?;
      });
    } catch (e) {
      setState(() => _error = e.toString().replaceFirst('Exception: ', ''));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _runAction(Future<Map<String, dynamic>> Function() fn) async {
    if (_busy) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final res = await fn();
      _reasonCtrl.clear();
      setState(() {
        _attendance = res['attendance'] as Map<String, dynamic>?;
      });
      if (mounted && res['message'] != null) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(res['message'] as String)),
        );
      }
    } catch (e) {
      setState(() => _error = e.toString().replaceFirst('Exception: ', ''));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  String _fmtDuration(int seconds) {
    final h = seconds ~/ 3600;
    final m = (seconds % 3600) ~/ 60;
    return h > 0 ? '${h}h ${m}m' : '${m}m';
  }

  String _fmtTime(dynamic iso) {
    if (iso == null) return '—';
    final dt = DateTime.parse(iso as String).toLocal();
    return DateFormat('hh:mm a').format(dt);
  }

  @override
  Widget build(BuildContext context) {
    final clockedIn = _attendance != null;
    final clockedOut = _attendance?['clockOutAt'] != null;
    final activeInterval = _attendance?['activeInterval'] as Map<String, dynamic>?;
    final status = _attendance?['status'] as String? ?? 'NOT_CLOCKED_IN';

    return Scaffold(
      appBar: AppBar(
        backgroundColor: Colors.black,
        foregroundColor: Colors.white,
        title: Text('${widget.user['name']} (${widget.user['employeeCode']})',
            style: const TextStyle(fontSize: 16)),
        actions: [
          IconButton(
            icon: const Icon(Icons.history),
            tooltip: 'My Attendance',
            onPressed: () => Navigator.of(context).push(
              MaterialPageRoute(builder: (_) => const HistoryScreen()),
            ),
          ),
          IconButton(
            icon: const Icon(Icons.logout),
            tooltip: 'Logout',
            onPressed: () async {
              await ApiService.logout();
              widget.onLogout();
            },
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: _loadToday,
        child: _loading
            ? const Center(child: CircularProgressIndicator(color: Colors.black))
            : ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  if (_error != null)
                    Container(
                      padding: const EdgeInsets.all(12),
                      margin: const EdgeInsets.only(bottom: 12),
                      decoration: BoxDecoration(
                        color: const Color(0xFFFEE2E2),
                        borderRadius: BorderRadius.circular(10),
                      ),
                      child: Text(_error!, style: const TextStyle(color: Color(0xFF991B1B))),
                    ),
                  Card(
                    elevation: 0,
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(14),
                      side: const BorderSide(color: Color(0xFFE4E4E7)),
                    ),
                    child: Padding(
                      padding: const EdgeInsets.all(16),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text('Date: $_workDate', style: const TextStyle(color: Colors.black54)),
                          const SizedBox(height: 6),
                          Text('Status: $status',
                              style: const TextStyle(fontSize: 20, fontWeight: FontWeight.bold)),
                          const SizedBox(height: 12),
                          Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              _Metric('In', _fmtTime(_attendance?['clockInAt'])),
                              _Metric('Out', _fmtTime(_attendance?['clockOutAt'])),
                              _Metric('Shop', _fmtDuration((_attendance?['shopWorkDurationSeconds'] ?? 0) as int)),
                              _Metric('Personal', _fmtDuration((_attendance?['personalWorkDurationSeconds'] ?? 0) as int)),
                              _Metric('Net', _fmtDuration((_attendance?['netDurationSeconds'] ?? 0) as int)),
                            ],
                          ),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(height: 16),
                  if (!clockedIn)
                    SizedBox(
                      height: 56,
                      child: ElevatedButton.icon(
                        style: ElevatedButton.styleFrom(
                          backgroundColor: Colors.black,
                          foregroundColor: Colors.white,
                          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                        ),
                        onPressed: _busy ? null : () => _runAction(ApiService.clockIn),
                        icon: const Icon(Icons.login),
                        label: const Text('CLOCK IN', style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold)),
                      ),
                    ),
                  if (clockedIn && !clockedOut) ...[
                    if (activeInterval == null) ...[
                      TextField(
                        controller: _reasonCtrl,
                        decoration: InputDecoration(
                          labelText: 'Optional reason for Shop/Personal work',
                          filled: true,
                          fillColor: Colors.white,
                          border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
                        ),
                      ),
                      const SizedBox(height: 12),
                      Row(
                        children: [
                          Expanded(
                            child: SizedBox(
                              height: 52,
                              child: ElevatedButton(
                                style: ElevatedButton.styleFrom(
                                  backgroundColor: const Color(0xFF3730A3),
                                  foregroundColor: Colors.white,
                                ),
                                onPressed: _busy
                                    ? null
                                    : () => _runAction(() => ApiService.startInterval('SHOP', _reasonCtrl.text)),
                                child: const Text('Start Shop Work'),
                              ),
                            ),
                          ),
                          const SizedBox(width: 10),
                          Expanded(
                            child: SizedBox(
                              height: 52,
                              child: ElevatedButton(
                                style: ElevatedButton.styleFrom(
                                  backgroundColor: const Color(0xFFB45309),
                                  foregroundColor: Colors.white,
                                ),
                                onPressed: _busy
                                    ? null
                                    : () => _runAction(() => ApiService.startInterval('PERSONAL', _reasonCtrl.text)),
                                child: const Text('Start Personal'),
                              ),
                            ),
                          ),
                        ],
                      ),
                    ] else ...[
                      SizedBox(
                        height: 56,
                        child: ElevatedButton.icon(
                          style: ElevatedButton.styleFrom(
                            backgroundColor: const Color(0xFFB45309),
                            foregroundColor: Colors.white,
                          ),
                          onPressed: _busy ? null : () => _runAction(ApiService.endInterval),
                          icon: const Icon(Icons.stop_circle),
                          label: Text(
                            'End ${activeInterval['type'] == 'SHOP' ? 'Shop Work' : 'Personal Work'}',
                            style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold),
                          ),
                        ),
                      ),
                    ],
                    const SizedBox(height: 14),
                    SizedBox(
                      height: 56,
                      child: ElevatedButton.icon(
                        style: ElevatedButton.styleFrom(
                          backgroundColor: const Color(0xFF15803D),
                          foregroundColor: Colors.white,
                          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                        ),
                        onPressed: _busy || activeInterval != null
                            ? null
                            : () => _runAction(ApiService.clockOut),
                        icon: const Icon(Icons.logout),
                        label: const Text('CLOCK OUT', style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold)),
                      ),
                    ),
                  ],
                  const SizedBox(height: 16),
                  const Text(
                    'Note: Shop Work is NOT deducted from working hours. Personal Work IS deducted. Employees cannot edit recorded times.',
                    style: TextStyle(fontSize: 12, color: Colors.black54),
                  ),
                ],
              ),
      ),
    );
  }
}

class _Metric extends StatelessWidget {
  final String label;
  final String value;
  const _Metric(this.label, this.value);

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        Text(label, style: const TextStyle(fontSize: 11, color: Colors.black54)),
        const SizedBox(height: 2),
        Text(value, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.bold)),
      ],
    );
  }
}
