import 'package:material_ui/material_ui.dart';

class KurbaHistoryPage extends StatefulWidget {
  const KurbaHistoryPage({super.key});

  @override
  State<KurbaHistoryPage> createState() => _KurbaHistoryPageState();
}

class _KurbaHistoryPageState extends State<KurbaHistoryPage> {
  final TextEditingController _searchController = TextEditingController();

  String _selectedFilter = 'All';

  final List<Map<String, dynamic>> _demoTransactions = [
    {
      'reference': 'FT240414PMGG',
      'provider': 'Commercial Bank of Ethiopia',
      'amount': 10000.00,
      'status': 'PENDING',
      'date': 'Demo record',
    },
    {
      'reference': 'TX908123456',
      'provider': 'Telebirr',
      'amount': 2500.00,
      'status': 'UNAVAILABLE',
      'date': 'Demo record',
    },
    {
      'reference': 'CB123456789',
      'provider': 'Commercial Bank of Ethiopia',
      'amount': 750.00,
      'status': 'MISMATCH',
      'date': 'Demo record',
    },
  ];

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  Color _statusColor(String status) {
    switch (status) {
      case 'SUCCESS':
        return const Color(0xFF15803D);
      case 'PENDING':
        return const Color(0xFFD97706);
      case 'MISMATCH':
        return const Color(0xFFDC2626);
      case 'UNAVAILABLE':
        return const Color(0xFF64748B);
      default:
        return Colors.grey;
    }
  }

  List<Map<String, dynamic>> get _filteredTransactions {
    return _demoTransactions.where((transaction) {
      final query = _searchController.text.toLowerCase();

      final matchesSearch =
          transaction['reference'].toString().toLowerCase().contains(query) ||
          transaction['provider'].toString().toLowerCase().contains(query);

      final matchesFilter =
          _selectedFilter == 'All' || transaction['status'] == _selectedFilter;

      return matchesSearch && matchesFilter;
    }).toList();
  }

  @override
  Widget build(BuildContext context) {
    final transactions = _filteredTransactions;

    return Scaffold(
      appBar: AppBar(
        title: const Text(
          'Transaction History',
          style: TextStyle(fontWeight: FontWeight.bold),
        ),
        backgroundColor: MyAppHistory.background,
      ),
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 600),
            child: Column(
              children: [
                Container(
                  width: double.infinity,
                  margin: const EdgeInsets.fromLTRB(20, 12, 20, 16),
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
                          'Demo records only. No real payments have been verified.',
                          style: TextStyle(
                            fontSize: 12,
                            color: Color(0xFF92400E),
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 20),
                  child: TextField(
                    controller: _searchController,
                    onChanged: (_) => setState(() {}),
                    decoration: InputDecoration(
                      hintText: 'Search transaction reference or provider',
                      prefixIcon: const Icon(Icons.search),
                      filled: true,
                      fillColor: Colors.white,
                      border: OutlineInputBorder(
                        borderRadius: BorderRadius.circular(14),
                        borderSide: BorderSide.none,
                      ),
                    ),
                  ),
                ),
                const SizedBox(height: 16),
                SizedBox(
                  height: 42,
                  child: ListView(
                    padding: const EdgeInsets.symmetric(horizontal: 20),
                    scrollDirection: Axis.horizontal,
                    children: [
                      for (final filter in [
                        'All',
                        'PENDING',
                        'SUCCESS',
                        'MISMATCH',
                        'UNAVAILABLE',
                      ])
                        Padding(
                          padding: const EdgeInsets.only(right: 8),
                          child: ChoiceChip(
                            label: Text(filter),
                            selected: _selectedFilter == filter,
                            onSelected: (_) {
                              setState(() => _selectedFilter = filter);
                            },
                          ),
                        ),
                    ],
                  ),
                ),
                const SizedBox(height: 12),
                Expanded(
                  child: transactions.isEmpty
                      ? const Center(
                          child: Column(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Icon(
                                Icons.search_off_rounded,
                                size: 46,
                                color: Color(0xFF9AA3B2),
                              ),
                              SizedBox(height: 12),
                              Text(
                                'No transactions found',
                                style: TextStyle(
                                  fontWeight: FontWeight.bold,
                                  fontSize: 16,
                                ),
                              ),
                              SizedBox(height: 6),
                              Text(
                                'Try another search or filter.',
                                style: TextStyle(color: Colors.black54),
                              ),
                            ],
                          ),
                        )
                      : ListView.separated(
                          padding: const EdgeInsets.fromLTRB(20, 8, 20, 24),
                          itemCount: transactions.length,
                          separatorBuilder: (_, _) =>
                              const SizedBox(height: 12),
                          itemBuilder: (context, index) {
                            final transaction = transactions[index];
                            final status = transaction['status'] as String;
                            final color = _statusColor(status);

                            return Container(
                              padding: const EdgeInsets.all(16),
                              decoration: BoxDecoration(
                                color: Colors.white,
                                borderRadius: BorderRadius.circular(18),
                                border: Border.all(
                                  color: const Color(0xFFE9ECF1),
                                ),
                              ),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Row(
                                    children: [
                                      const Icon(
                                        Icons.receipt_long_rounded,
                                        color: MyAppHistory.navy,
                                      ),
                                      const SizedBox(width: 10),
                                      Expanded(
                                        child: Text(
                                          transaction['reference'],
                                          style: const TextStyle(
                                            fontWeight: FontWeight.bold,
                                            fontSize: 14,
                                          ),
                                        ),
                                      ),
                                      Container(
                                        padding: const EdgeInsets.symmetric(
                                          horizontal: 10,
                                          vertical: 6,
                                        ),
                                        decoration: BoxDecoration(
                                          color: color.withValues(alpha: 0.10),
                                          borderRadius: BorderRadius.circular(
                                            20,
                                          ),
                                        ),
                                        child: Text(
                                          status,
                                          style: TextStyle(
                                            color: color,
                                            fontSize: 10,
                                            fontWeight: FontWeight.bold,
                                          ),
                                        ),
                                      ),
                                    ],
                                  ),
                                  const SizedBox(height: 14),
                                  Text(
                                    transaction['provider'],
                                    style: const TextStyle(
                                      color: Colors.black54,
                                      fontSize: 13,
                                    ),
                                  ),
                                  const SizedBox(height: 10),
                                  Row(
                                    mainAxisAlignment:
                                        MainAxisAlignment.spaceBetween,
                                    children: [
                                      Text(
                                        '${(transaction['amount'] as double).toStringAsFixed(2)} ETB',
                                        style: const TextStyle(
                                          fontSize: 18,
                                          fontWeight: FontWeight.bold,
                                          color: MyAppHistory.navy,
                                        ),
                                      ),
                                      Text(
                                        transaction['date'],
                                        style: const TextStyle(
                                          color: Colors.black45,
                                          fontSize: 11,
                                        ),
                                      ),
                                    ],
                                  ),
                                ],
                              ),
                            );
                          },
                        ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class MyAppHistory {
  static const navy = Color(0xFF101827);
  static const background = Color(0xFFF7F8FA);
}
