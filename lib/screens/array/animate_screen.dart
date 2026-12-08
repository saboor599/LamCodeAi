import 'package:flutter/material.dart';
import '../../utils/nav.dart';
import '../../theme/app_theme.dart';
import '../../widgets/array_box.dart';
import '../../widgets/meadow.dart';
import '../../utils/progress.dart';
class AnimateScreen extends StatefulWidget {
  const AnimateScreen({super.key});
  @override
  State<AnimateScreen> createState() => _AnimateScreenState();
}
class _AnimateScreenState extends State<AnimateScreen> {
  List<int?> array = [];
  bool arrayCreated = false;
  int? highlightedIndex;
  final TextEditingController controller =
      TextEditingController();
  Future<int?> askNumber(String title, String hint) async {
    controller.clear();
    return showDialog<int>(
      context: context,
      builder: (context) {
        return AlertDialog(
          title: Text(title),
          content: TextField(
            controller: controller,
            keyboardType:
                TextInputType.number,
            decoration: InputDecoration(
              hintText: hint,
              border:
                  OutlineInputBorder(
                borderRadius:
                    BorderRadius.circular(12),
              ),
            ),
          ),
          actions: [
            TextButton(
              onPressed: () =>
                  Navigator.pop(context),
              child:
                  const Text("Cancel"),
            ),
            ElevatedButton(
              onPressed: () {
                Navigator.pop(
                  context,
                  int.tryParse(
                    controller.text,
                  ),
                );
              },
              child:
                  const Text("OK"),
            ),
          ],
        );
      },
    );
  }
  void createArray() async {
    int? size =
        await askNumber(
      "Create Array",
      "Enter array size",
    );
    if (size == null || size <= 0) {
      return;
    }
    setState(() {
      array =
          List.generate(
            size,
            (index) => null,
          );
      arrayCreated = true;
    });
  }
  void addValue() async {
    if (!arrayCreated) return;
    int? index =
        await askNumber(
      "Add Element",
      "Enter index",
    );
    if (index == null ||
        index < 0 ||
        index >= array.length) {
      return;
    }
    int? value =
        await askNumber(
      "Add Element",
      "Enter value",
    );
    if (value == null) return;
    setState(() {
      array[index] = value;
    });
  }
  void deleteValue() async {
    if (!arrayCreated) return;
    int? index =
        await askNumber(
      "Delete Element",
      "Enter index",
    );
    if (index == null ||
        index < 0 ||
        index >= array.length) {
      return;
    }
    setState(() {
      array[index] = null;
    });
  }
  void traverse() async {
    if (!arrayCreated) return;
    int? index =
        await askNumber(
      "Traverse Array",
      "Enter index",
    );
    if (index == null ||
        index < 0 ||
        index >= array.length) {
      return;
    }
    setState(() {
      highlightedIndex = index;
    });
    await Future.delayed(
      const Duration(seconds: 2),
    );
    if (!mounted) return;
    setState(() {
      highlightedIndex = null;
    });
  }
  void finishModule() {
    Progress.markArrayAnimateCompleted();
    popToBuilding(context);
  }
  @override
  Widget build(BuildContext context) {
    return MeadowScaffold(
      title: "Animate Array",
      subtitle: "create · add · delete · traverse",
      showStats: true,
      hills: .14,
      seed: 61,
      body: SafeArea(
        top: false,
        child: Column(
          children: [
            const SizedBox(height: 6),
            Expanded(
              child: Container(
                margin: const EdgeInsets.symmetric(horizontal: 16),
                padding: const EdgeInsets.all(16),
                decoration: BoxDecoration(
                  color: LamColors.cream,
                  borderRadius: BorderRadius.circular(22),
                  boxShadow: const [
                    BoxShadow(color: Color(0x292D5578), blurRadius: 22, offset: Offset(0, 8)),
                  ],
                ),
                child: CustomPaint(
                  painter: _GridPaper(),
                  child: Column(
                    children: [
                      Row(
                        children: [
                          Text("array canvas", style: LamText.h(19)),
                          const Spacer(),
                          if (arrayCreated)
                            Text("size = ${array.length}", style: LamText.code(12.5, color: LamColors.ink)),
                        ],
                      ),
                      const SizedBox(height: 16),
                      Expanded(
                        child: !arrayCreated
                            ? Center(
                                child: Text(
                                  "tap create to build\nyour first array",
                                  textAlign: TextAlign.center,
                                  style: LamText.h(18, color: LamColors.lockedText, weight: FontWeight.w700),
                                ),
                              )
                            : ScrollConfiguration(
                                behavior: const ScrollBehavior().copyWith(
                                  overscroll: false,
                                ),
                                child: SingleChildScrollView(
                                  physics: const ClampingScrollPhysics(),
                                  child: Wrap(
                                    spacing: 6,
                                    runSpacing: 14,
                                    alignment: WrapAlignment.center,
                                    children: List.generate(
                                      array.length,
                                      (index) => ArrayBox(
                                        index: index,
                                        value: array[index],
                                        highlighted: highlightedIndex == index,
                                      ),
                                    ),
                                  ),
                                ),
                              ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 14, 16, 0),
              child: Column(
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: ActionButton(
                          text: "Create",
                          icon: Icons.add_box_rounded,
                          color: LamColors.blue,
                          onTap: arrayCreated ? null : createArray,
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: ActionButton(
                          text: "Add",
                          icon: Icons.add_circle_rounded,
                          color: LamColors.yellow,
                          onTap: addValue,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      Expanded(
                        child: ActionButton(
                          text: "Delete",
                          icon: Icons.delete_rounded,
                          color: LamColors.coral,
                          onTap: deleteValue,
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: ActionButton(
                          text: "Traverse",
                          icon: Icons.arrow_forward_rounded,
                          color: LamColors.green,
                          onTap: traverse,
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 14, 16, 16),
              child: LamPill(
                label: "DONE",
                icon: Icons.check_circle_rounded,
                height: 58,
                onTap: finishModule,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
class _GridPaper extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final p = Paint()
      ..color = const Color(0x2178A0BE)
      ..strokeWidth = 1;
    for (double x = 0; x < size.width; x += 22) {
      canvas.drawLine(Offset(x, 0), Offset(x, size.height), p);
    }
    for (double y = 0; y < size.height; y += 22) {
      canvas.drawLine(Offset(0, y), Offset(size.width, y), p);
    }
  }
  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}
class ActionButton extends StatelessWidget {
  final String text;
  final IconData icon;
  final Color color;
  final VoidCallback? onTap;
  const ActionButton({
    super.key,
    required this.text,
    required this.icon,
    required this.color,
    required this.onTap,
  });
  @override
  Widget build(BuildContext context) {
    return LamPill(
      label: text,
      icon: icon,
      color: color,
      height: 54,
      fontSize: 19,
      onTap: onTap,
    );
  }
}