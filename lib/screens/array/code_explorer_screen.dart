import 'package:flutter/material.dart';
import '../../utils/nav.dart';
import '../../theme/app_theme.dart';
import '../../utils/progress.dart';
import '../../widgets/meadow.dart';
class CodeExplorerScreen extends StatefulWidget {
  const CodeExplorerScreen({super.key});
  @override
  State<CodeExplorerScreen> createState() =>
      _CodeExplorerScreenState();
}
class _CodeExplorerScreenState 
extends State<CodeExplorerScreen> {
  int selectedLine = 0;
  final List<Map<String,String>> codeLines = [
    {
      "code":"int[] arr = new int[5];",
      "explanation":
      "Creates an integer array with 5 empty spaces."
    },
    {
      "code":"arr[0] = 10;",
      "explanation":
      "Stores 10 at the first index."
    },
    {
      "code":"arr[1] = 20;",
      "explanation":
      "Stores 20 at index 1."
    },
    {
      "code":"System.out.println(arr[0]);",
      "explanation":
      "Displays the value stored at index 0."
    },
  ];
  void completeLearn(){
    Progress.markArrayLearnCompleted();
    popToBuilding(context);
  }
  @override
  Widget build(BuildContext context) {
    return MeadowScaffold(
      title: "Java Code Explorer",
      subtitle: "array creation · tap a line",
      showStats: true,
      hills: .16,
      seed: 51,
      body: SafeArea(
        top: false,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 6, 16, 16),
          child: Column(
            children: [
              Chalkboard(
                fileName: "ArrayCreation.java",
                padding: const EdgeInsets.fromLTRB(0, 12, 0, 12),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: List.generate(
                    codeLines.length,
                    (index) {
                      final active = selectedLine == index;
                      return GestureDetector(
                        onTap: () {
                          setState(() {
                            selectedLine = index;
                          });
                        },
                        child: AnimatedContainer(
                          duration: const Duration(milliseconds: 200),
                          padding: const EdgeInsets.symmetric(vertical: 9, horizontal: 12),
                          decoration: BoxDecoration(
                            color: active ? LamColors.yellow.withValues(alpha: .22) : Colors.transparent,
                            border: Border(
                              left: BorderSide(color: active ? LamColors.yellow : Colors.transparent, width: 5),
                            ),
                          ),
                          child: Row(
                            children: [
                              SizedBox(
                                width: 18,
                                child: Text(
                                  "${index + 1}",
                                  textAlign: TextAlign.right,
                                  style: LamText.code(14, color: const Color(0xFF8FA898)),
                                ),
                              ),
                              const SizedBox(width: 12),
                              Expanded(
                                child: Text(
                                  codeLines[index]["code"]!,
                                  style: LamText.code(14.5),
                                ),
                              ),
                            ],
                          ),
                        ),
                      );
                    },
                  ),
                ),
              ),
              const SizedBox(height: 16),
              Expanded(
                child: LamCard(
                  child: SingleChildScrollView(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Text("line ${selectedLine + 1} of ${codeLines.length}", style: LamText.small()),
                            const Spacer(),
                            const LamTag('explain'),
                          ],
                        ),
                        const SizedBox(height: 10),
                        AnimatedSwitcher(
                          duration: const Duration(milliseconds: 250),
                          child: Text(
                            codeLines[selectedLine]["explanation"]!,
                            key: ValueKey(selectedLine),
                            style: LamText.h(21, weight: FontWeight.w700).copyWith(height: 1.25),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
              const SizedBox(height: 14),
              LamPill(
                label: "DONE / NEXT →",
                onTap: completeLearn,
              ),
            ],
          ),
        ),
      ),
    );
  }
}