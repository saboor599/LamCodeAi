import 'package:flutter/material.dart';
import 'screens/auth/login_screen.dart';
import 'services/tracking_service.dart';
import 'theme/app_theme.dart';
import 'widgets/lam_puppet.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  TrackingService.start(); // app time + answers for the teacher dashboard
  runApp(const LamCode());
}

class LamCode extends StatelessWidget {
  const LamCode({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      debugShowCheckedModeBanner: false,
      title: 'lamcode',
      theme: AppTheme.lightTheme,
      navigatorKey: LamPuppet.navigatorKey,
      // Mr. Lam hangs on his string over every page once a student logs in
      builder: (context, child) => PuppetHost(child: child ?? const SizedBox.shrink()),
      home: const LoginScreen(),
    );
  }
}
