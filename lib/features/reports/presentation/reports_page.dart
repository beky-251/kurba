import 'package:material_ui/material_ui.dart';

class KurbaReportsPage extends StatefulWidget {
  const KurbaReportsPage({super.key});

  @override
  State<KurbaReportsPage> createState() => _KurbaReportsPageState();
}

class _KurbaReportsPageState extends State<KurbaReportsPage> {
  String _period = '7 days';

  static const navy = Color(0xFF101827);
  static const amber = Color(0xFFF59E0B);
  static const green = Color(0xFF15803D);
  static const red = Color(0xFFDC2626);
  static const muted = Color(0xFF64748B);

  Widget _metricCard({
    required String title,
    required String value,
    required String subtitle,
    required IconData icon,
    required Color color,
  }) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: const Color(0xFFE9ECF1)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Expanded(
                child: Text(
                  title,
                  style: const TextStyle(
                    color: muted,
                    fontSize: 12,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ),
              Icon(icon, color: color, size: 21),
            ],
          ),
          const SizedBox(height: 13),
          Text(
            value,
            style: const TextStyle(
              color: navy,
              fontSize: 25,
              fontWeight: FontWeight.w800,
            ),
          ),
          const SizedBox(height: 5),
          Text(subtitle, style: const TextStyle(color: muted, fontSize: 11)),
        ],
      ),
    );
  }

  Widget _activityBar(String day, double value) {
    return Expanded(
      child: Column(
        mainAxisAlignment: MainAxisAlignment.end,
        children: [
          Expanded(
            child: Align(
              alignment: Alignment.bottomCenter,
              child: FractionallySizedBox(
                heightFactor: value,
                widthFactor: 0.48,
                child: Container(
                  decoration: BoxDecoration(
                    color: amber,
                    borderRadius: BorderRadius.circular(6),
                  ),
                ),
              ),
            ),
          ),
          const SizedBox(height: 8),
          Text(day, style: const TextStyle(fontSize: 11, color: muted)),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text(
          'Reports & Analytics',
          style: TextStyle(fontWeight: FontWeight.bold),
        ),
        backgroundColor: const Color(0xFFF7F8FA),
      ),
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 650),
            child: ListView(
              padding: const EdgeInsets.fromLTRB(20, 12, 20, 30),
              children: [
                Container(
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(
                    color: const Color(0xFFFFF7E6),
                    borderRadius: BorderRadius.circular(14),
                    border: Border.all(color: const Color(0xFFFDE3A7)),
                  ),
                  child: const Row(
                    children: [
                      Icon(Icons.info_outline, color: Color(0xFFB45309)),
                      SizedBox(width: 10),
                      Expanded(
                        child: Text(
                          'Demo analytics only. These figures are not real payment data.',
                          style: TextStyle(
                            color: Color(0xFF92400E),
                            fontSize: 12,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 22),
                const Text(
                  'Verification overview',
                  style: TextStyle(
                    fontSize: 20,
                    fontWeight: FontWeight.w800,
                    color: navy,
                  ),
                ),
                const SizedBox(height: 5),
                const Text(
                  'Monitor your payment verification activity.',
                  style: TextStyle(color: muted, fontSize: 13),
                ),
                const SizedBox(height: 18),
                Wrap(
                  spacing: 8,
                  children: ['7 days', '30 days', '90 days']
                      .map(
                        (period) => ChoiceChip(
                          label: Text(period),
                          selected: _period == period,
                          onSelected: (_) {
                            setState(() => _period = period);
                          },
                        ),
                      )
                      .toList(),
                ),
                const SizedBox(height: 18),
                GridView.count(
                  crossAxisCount: 2,
                  shrinkWrap: true,
                  physics: const NeverScrollableScrollPhysics(),
                  crossAxisSpacing: 12,
                  mainAxisSpacing: 12,
                  childAspectRatio: 1.65,
                  children: [
                    _metricCard(
                      title: 'Total requests',
                      value: '128',
                      subtitle: 'Demo requests',
                      icon: Icons.receipt_long_rounded,
                      color: navy,
                    ),
                    _metricCard(
                      title: 'Successful',
                      value: '96',
                      subtitle: 'Demo only',
                      icon: Icons.check_circle_outline,
                      color: green,
                    ),
                    _metricCard(
                      title: 'Pending',
                      value: '18',
                      subtitle: 'Awaiting confirmation',
                      icon: Icons.hourglass_empty_rounded,
                      color: amber,
                    ),
                    _metricCard(
                      title: 'Mismatched',
                      value: '14',
                      subtitle: 'Require attention',
                      icon: Icons.error_outline_rounded,
                      color: red,
                    ),
                  ],
                ),
                const SizedBox(height: 28),
                const Text(
                  'Verification activity',
                  style: TextStyle(
                    fontSize: 18,
                    fontWeight: FontWeight.bold,
                    color: navy,
                  ),
                ),
                const SizedBox(height: 5),
                const Text(
                  'Illustrative daily activity',
                  style: TextStyle(color: muted, fontSize: 12),
                ),
                const SizedBox(height: 18),
                Container(
                  height: 190,
                  padding: const EdgeInsets.fromLTRB(14, 16, 14, 12),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(18),
                    border: Border.all(color: const Color(0xFFE9ECF1)),
                  ),
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      _activityBar('Mon', 0.45),
                      _activityBar('Tue', 0.75),
                      _activityBar('Wed', 0.55),
                      _activityBar('Thu', 0.90),
                      _activityBar('Fri', 0.65),
                      _activityBar('Sat', 0.35),
                      _activityBar('Sun', 0.60),
                    ],
                  ),
                ),
                const SizedBox(height: 28),
                const Text(
                  'Provider breakdown',
                  style: TextStyle(
                    fontSize: 18,
                    fontWeight: FontWeight.bold,
                    color: navy,
                  ),
                ),
                const SizedBox(height: 12),
                _providerRow('Commercial Bank of Ethiopia', '72', 0.56),
                const SizedBox(height: 14),
                _providerRow('Telebirr', '42', 0.33),
                const SizedBox(height: 14),
                _providerRow('Other providers', '14', 0.11),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Widget _providerRow(String name, String count, double progress) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Expanded(
              child: Text(
                name,
                style: const TextStyle(
                  color: navy,
                  fontWeight: FontWeight.w600,
                  fontSize: 12,
                ),
              ),
            ),
            Text(
              count,
              style: const TextStyle(color: muted, fontWeight: FontWeight.bold),
            ),
          ],
        ),
        const SizedBox(height: 8),
        ClipRRect(
          borderRadius: BorderRadius.circular(10),
          child: LinearProgressIndicator(
            value: progress,
            minHeight: 8,
            backgroundColor: const Color(0xFFE9ECF1),
            valueColor: const AlwaysStoppedAnimation<Color>(amber),
          ),
        ),
      ],
    );
  }
}
