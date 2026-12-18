import 'package:material_ui/material_ui.dart';

class KurbaProfilePage extends StatelessWidget {
  const KurbaProfilePage({super.key});

  static const Color navy = Color(0xFF101827);
  static const Color amber = Color(0xFFF59E0B);
  static const Color muted = Color(0xFF64748B);

  Widget _profileOption({
    required IconData icon,
    required String title,
    required String subtitle,
  }) {
    return ListTile(
      contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 5),
      leading: Container(
        width: 42,
        height: 42,
        decoration: BoxDecoration(
          color: const Color(0xFFF1F5F9),
          borderRadius: BorderRadius.circular(12),
        ),
        child: Icon(icon, color: navy),
      ),
      title: Text(
        title,
        style: const TextStyle(fontWeight: FontWeight.w600, color: navy),
      ),
      subtitle: Text(
        subtitle,
        style: const TextStyle(color: muted, fontSize: 12),
      ),
      trailing: const Icon(Icons.chevron_right, color: muted),
      onTap: () {},
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFFF8FAFC),
      appBar: AppBar(
        title: const Text(
          'Profile',
          style: TextStyle(fontWeight: FontWeight.bold),
        ),
        backgroundColor: Colors.white,
        foregroundColor: navy,
        elevation: 0,
      ),
      body: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          Container(
            padding: const EdgeInsets.all(24),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(20),
              border: Border.all(color: const Color(0xFFE2E8F0)),
            ),
            child: Column(
              children: [
                CircleAvatar(
                  radius: 36,
                  backgroundColor: const Color(0xFFFFF7ED),
                  child: Icon(Icons.person, size: 38, color: amber),
                ),
                const SizedBox(height: 14),
                const Text(
                  'KURBA User',
                  style: TextStyle(
                    fontSize: 20,
                    fontWeight: FontWeight.bold,
                    color: navy,
                  ),
                ),
                const SizedBox(height: 5),
                const Text(
                  'Account setup coming soon',
                  style: TextStyle(color: muted),
                ),
                const SizedBox(height: 14),
                Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 12,
                    vertical: 6,
                  ),
                  decoration: BoxDecoration(
                    color: const Color(0xFFFFF7ED),
                    borderRadius: BorderRadius.circular(20),
                  ),
                  child: const Text(
                    'DEMO PROFILE',
                    style: TextStyle(
                      color: Color(0xFFD97706),
                      fontSize: 11,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 24),
          const Text(
            'ACCOUNT',
            style: TextStyle(
              fontSize: 12,
              fontWeight: FontWeight.bold,
              color: muted,
              letterSpacing: 1,
            ),
          ),
          const SizedBox(height: 8),
          Card(
            color: Colors.white,
            elevation: 0,
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(16),
              side: const BorderSide(color: Color(0xFFE2E8F0)),
            ),
            child: Column(
              children: [
                _profileOption(
                  icon: Icons.person_outline,
                  title: 'Personal information',
                  subtitle: 'Manage your account details',
                ),
                const Divider(height: 1, indent: 72),
                _profileOption(
                  icon: Icons.business_outlined,
                  title: 'Business details',
                  subtitle: 'Manage your business profile',
                ),
                const Divider(height: 1, indent: 72),
                _profileOption(
                  icon: Icons.notifications_outlined,
                  title: 'Notifications',
                  subtitle: 'Manage notification preferences',
                ),
                const Divider(height: 1, indent: 72),
                _profileOption(
                  icon: Icons.security_outlined,
                  title: 'Security',
                  subtitle: 'Account security and access',
                ),
              ],
            ),
          ),
          const SizedBox(height: 24),
          const Text(
            'SUPPORT',
            style: TextStyle(
              fontSize: 12,
              fontWeight: FontWeight.bold,
              color: muted,
              letterSpacing: 1,
            ),
          ),
          const SizedBox(height: 8),
          Card(
            color: Colors.white,
            elevation: 0,
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(16),
              side: const BorderSide(color: Color(0xFFE2E8F0)),
            ),
            child: Column(
              children: [
                _profileOption(
                  icon: Icons.help_outline,
                  title: 'Help and support',
                  subtitle: 'Get assistance with KURBA',
                ),
                const Divider(height: 1, indent: 72),
                _profileOption(
                  icon: Icons.info_outline,
                  title: 'About KURBA',
                  subtitle: 'Scan. Verify. Confirm.',
                ),
              ],
            ),
          ),
          const SizedBox(height: 24),
          const Center(
            child: Text(
              'KURBA â€¢ Scan. Verify. Confirm.',
              style: TextStyle(color: muted, fontSize: 12),
            ),
          ),
          const SizedBox(height: 20),
        ],
      ),
    );
  }
}
