import 'package:flutter/material.dart';
import '../../utils/progress.dart';
import '../../widgets/meadow.dart';
import 'learn_screen.dart';
import 'animate_screen.dart';
import 'master_screen.dart';

class ArrayBuildingScreen extends StatefulWidget {
  const ArrayBuildingScreen({super.key});

  @override
  State<ArrayBuildingScreen> createState() => _ArrayBuildingScreenState();
}

class _ArrayBuildingScreenState extends State<ArrayBuildingScreen> {
  void _open(Widget page) {
    Navigator.push(
      context,
      MaterialPageRoute(builder: (context) => page),
    ).then((_) {
      if (mounted) setState(() {});
    });
  }

  @override
  Widget build(BuildContext context) {
    return TopicBuildingView(
      topic: "arrays",
      subtitle: "level 1 · the array academy",
      master: FloorInfo(
        title: "MASTER",
        subtitle: Progress.arrayAnimateCompleted
            ? "Practice & Challenges"
            : "Complete Animate First 🔒",
        unlocked: Progress.arrayMasterUnlocked,
        completed: Progress.arrayMasterCompleted,
        onTap: () => _open(const MasterScreen()),
      ),
      animate: FloorInfo(
        title: "ANIMATE",
        subtitle: Progress.arrayAnimateCompleted
            ? "Completed ✅"
            : Progress.arrayAnimateUnlocked
                ? "Interactive Visualizations"
                : "Complete Learn First 🔒",
        unlocked: Progress.arrayAnimateUnlocked,
        completed: Progress.arrayAnimateCompleted,
        onTap: () => _open(const AnimateScreen()),
      ),
      learn: FloorInfo(
        title: "LEARN",
        subtitle: Progress.arrayLearnCompleted
            ? "Completed ✅"
            : "Theory + Code Explorer",
        unlocked: true,
        completed: Progress.arrayLearnCompleted,
        onTap: () => _open(const LearnScreen()),
      ),
    );
  }
}
