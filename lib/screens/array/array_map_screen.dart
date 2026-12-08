import 'package:flutter/material.dart';
import '../../utils/nav.dart';
import '../../theme/app_theme.dart';
import '../../widgets/meadow.dart';
import 'array_building_screen.dart';

class ArrayMapScreen extends StatelessWidget {
  const ArrayMapScreen({super.key});

  final List<Map<String, dynamic>> lessons = const [
    {
      "title": "Array Creation",
      "number": "1",
      "unlocked": true,
      "color": LamColors.orange,
    },
    {
      "title": "Accessing Elements",
      "number": "2",
      "unlocked": false,
      "color": LamColors.blue,
    },
    {
      "title": "Insertion",
      "number": "3",
      "unlocked": false,
      "color": LamColors.green,
    },
    {
      "title": "Deletion",
      "number": "4",
      "unlocked": false,
      "color": LamColors.coral,
    },
    {
      "title": "Searching",
      "number": "5",
      "unlocked": false,
      "color": LamColors.lavender,
    },
  ];

  void _open(BuildContext context, int index) {
    if (index == 0) {
      pushTopicBuilding(context, (context) => const ArrayBuildingScreen());
    }
  }

  @override
  Widget build(BuildContext context) {
    final open = lessons.where((l) => l["unlocked"] == true).length;
    return MeadowScaffold(
      title: "Arrays",
      subtitle: "$open of ${lessons.length} lessons open",
      showStats: true,
      hills: .7,
      flowers: 26,
      seed: 31,
      farHill: true,
      body: LayoutBuilder(
        builder: (context, box) {
          final w = box.maxWidth;
          const step = 104.0;
          final h = step * lessons.length + 140;
          final pts = [
            for (var i = 0; i < lessons.length; i++)
              Offset(i.isEven ? w * .26 : w * .72, h - 70 - i * step),
          ];
          final flag = Offset(w * .72, 70);
          return SingleChildScrollView(
            reverse: true,
            child: SizedBox(
              height: h,
              child: Stack(
                clipBehavior: Clip.none,
                children: [
                  Positioned.fill(child: CustomPaint(painter: _LessonPathPainter([...pts, flag]))),
                  Positioned(
                    left: flag.dx - 6,
                    top: flag.dy - 64,
                    child: const SizedBox(width: 48, height: 64, child: CustomPaint(painter: _FlagPainter())),
                  ),
                  Positioned(
                    right: w - flag.dx + 14,
                    top: flag.dy - 54,
                    child: Text("badge at the end!", style: LamText.h(14)),
                  ),
                  Positioned(left: 6, top: h * .45, child: const MeadowTree(scale: .55, tone: 2)),
                  Positioned(right: 2, top: h * .7, child: const MeadowTree(scale: .6, tone: 1)),
                  for (var i = 0; i < lessons.length; i++) _lessonAt(context, i, pts[i], w),
                ],
              ),
            ),
          );
        },
      ),
    );
  }

  Widget _lessonAt(BuildContext context, int index, Offset p, double w) {
    final lesson = lessons[index];
    final unlocked = lesson["unlocked"] as bool;
    final left = p.dx < w / 2;
    final node = LessonNode(
      title: lesson["title"],
      number: lesson["number"],
      color: lesson["color"],
      unlocked: unlocked,
      onTap: unlocked ? () => _open(context, index) : null,
    );
    final label = GestureDetector(
      onTap: unlocked ? () => _open(context, index) : null,
      child: Column(
        crossAxisAlignment: left ? CrossAxisAlignment.start : CrossAxisAlignment.end,
        mainAxisSize: MainAxisSize.min,
        children: [
          Text("lesson ${lesson["number"]}", style: LamText.small(color: const Color(0xFF2F5A2A))),
          const SizedBox(height: 2),
          Text(
            (lesson["title"] as String).toLowerCase(),
            style: LamText.h(20, color: unlocked ? LamColors.ink : const Color(0xFF4F6A40)),
          ),
          if (unlocked) ...[
            const SizedBox(height: 8),
            SizedBox(
              width: 100,
              child: LamPill(
                label: "start",
                icon: Icons.play_arrow_rounded,
                height: 36,
                fontSize: 15,
                onTap: () => _open(context, index),
              ),
            ),
          ],
        ],
      ),
    );
    return Positioned(
      left: left ? p.dx - 34 : null,
      right: left ? null : w - p.dx - 34,
      top: p.dy - 34,
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: left
            ? [node, const SizedBox(width: 12), label]
            : [label, const SizedBox(width: 12), node],
      ),
    );
  }
}

class _LessonPathPainter extends CustomPainter {
  final List<Offset> pts;
  _LessonPathPainter(this.pts);

  @override
  void paint(Canvas canvas, Size size) {
    final path = Path()..moveTo(pts.first.dx, pts.first.dy);
    for (var i = 1; i < pts.length; i++) {
      final a = pts[i - 1], b = pts[i];
      final midY = (a.dy + b.dy) / 2;
      path.cubicTo(a.dx, midY, b.dx, midY, b.dx, b.dy);
    }
    canvas.drawPath(
      path,
      Paint()
        ..color = const Color(0xFFF3DFA6)
        ..style = PaintingStyle.stroke
        ..strokeWidth = 26
        ..strokeCap = StrokeCap.round,
    );
    for (final p in pts.take(pts.length - 1)) {
      canvas.drawOval(
        Rect.fromCenter(center: p + const Offset(0, 30), width: 80, height: 20),
        Paint()..color = const Color(0x596FA43F),
      );
    }
  }

  @override
  bool shouldRepaint(covariant _LessonPathPainter old) => old.pts != pts;
}

class _FlagPainter extends CustomPainter {
  const _FlagPainter();

  @override
  void paint(Canvas canvas, Size size) {
    final ink = Paint()
      ..color = LamColors.ink
      ..style = PaintingStyle.stroke
      ..strokeWidth = 3.5
      ..strokeJoin = StrokeJoin.round;
    canvas.drawLine(Offset(6, size.height), const Offset(6, 4), ink);
    final flag = Path()
      ..moveTo(6, 4)
      ..lineTo(44, 16)
      ..lineTo(6, 30)
      ..close();
    canvas.drawPath(flag, Paint()..color = LamColors.yellow);
    canvas.drawPath(flag, ink..strokeWidth = 2.5);
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}

class LessonNode extends StatelessWidget {
  final String title;
  final String number;
  final Color color;
  final bool unlocked;
  final VoidCallback? onTap;

  const LessonNode({
    super.key,
    required this.title,
    required this.number,
    required this.color,
    required this.unlocked,
    this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return LamNode(
      state: unlocked ? NodeState.now : NodeState.locked,
      label: number,
      color: color,
      size: 68,
      onTap: onTap,
    );
  }
}
