import 'package:flutter/material.dart';
import '../services/api_service.dart';

class HistoryScreen extends StatefulWidget {
  const HistoryScreen({super.key});

  @override
  State<HistoryScreen> createState() => _HistoryScreenState();
}

class _HistoryScreenState extends State<HistoryScreen> {
  List<dynamic> _records = [];
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    ApiService.getHistory()
        .then((res) => setState(() => _records = (res['records'] as List<dynamic>? ?? [])))
        .catchError((e) => setState(() => _error = e.toString().replaceFirst('Exception: ', '')))
        .whenComplete(() => setState(() => _loading = false));
  }

  String _fmt(int s) {
    final h = s ~/ 3600;
    final m = (s % 3600) ~/ 60;
    return h > 0 ? '${h}h ${m}m' : '${m}m';
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        backgroundColor: Colors.black,
        foregroundColor: Colors.white,
        title: const Text('My Attendance History'),
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator(color: Colors.black))
          : _error != null
              ? Center(child: Text(_error!))
              : _records.isEmpty
                  ? const Center(child: Text('No attendance records yet.'))
                  : ListView.builder(
                      padding: const EdgeInsets.all(12),
                      itemCount: _records.length,
                      itemBuilder: (ctx, i) {
                        final r = _records[i] as Map<String, dynamic>;
                        return Card(
                          elevation: 0,
                          margin: const EdgeInsets.only(bottom: 10),
                          child: ListTile(
                            title: Text('${r['workDate']} — ${r['status']}',
                                style: const TextStyle(fontWeight: FontWeight.bold)),
                            subtitle: Text(
                              'Gross: ${_fmt((r['grossDurationSeconds'] ?? 0) as int)}  |  '
                              'Shop: ${_fmt((r['shopWorkDurationSeconds'] ?? 0) as int)}  |  '
                              'Personal: ${_fmt((r['personalWorkDurationSeconds'] ?? 0) as int)}  |  '
                              'Net: ${_fmt((r['netDurationSeconds'] ?? 0) as int)}',
                            ),
                          ),
                        );
                      },
                    ),
    );
  }
}
