import 'package:flutter/material.dart';
import '../services/analytics_service.dart';
import '../theme/app_theme.dart';
import '../widgets/meadow.dart';
import '../widgets/mr_lam.dart';

const _topics = [
  ('array', 'Arrays', LamColors.orange),
  ('linkedlist', 'Linked Lists', LamColors.green),
  ('stack', 'Stacks', LamColors.coral),
  ('queue', 'Queues', LamColors.blue),
  ('tree', 'Trees', LamColors.teal),
  ('graph', 'Graphs', LamColors.lavender),
];

typedef _Log = List<Map<String, dynamic>>;

class AnalyticsScreen extends StatelessWidget {
  const AnalyticsScreen({super.key});

  static DateTime _day(Map<String, dynamic> e) =>
      DateTime.fromMillisecondsSinceEpoch(e['ts'] as int);

  static bool _sameDay(DateTime a, DateTime b) =>
      a.year == b.year && a.month == b.month && a.day == b.day;

  Widget _tile(Color accent, String value, String label) => Expanded(
        child: LamCard(
          margin: const EdgeInsets.symmetric(horizontal: 4),
          padding: const EdgeInsets.fromLTRB(6, 12, 6, 14),
          child: Column(children: [
            Container(
              width: 26,
              height: 6,
              decoration: BoxDecoration(color: accent, borderRadius: BorderRadius.circular(9)),
            ),
            const SizedBox(height: 10),
            FittedBox(child: Text(value, style: LamText.h(30))),
            const SizedBox(height: 4),
            Text(label.toLowerCase(), style: LamText.small()),
          ]),
        ),
      );

  Widget _card(String title, Widget child) => LamCard(
        margin: const EdgeInsets.only(top: 14),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(title.toLowerCase(), style: LamText.h(21)),
          const SizedBox(height: 12),
          child,
        ]),
      );

  /// [answered, correct] for one topic.
  List<int> _stats(_Log log, String key) {
    final mine = log.where((e) => e['t'] == key);
    return [mine.length, mine.where((e) => e['c'] == true).length];
  }

  Widget _topicRow((String, String, Color) t, _Log log) {
    final s = _stats(log, t.$1);
    final pct = s[0] == 0 ? 0.0 : s[1] / s[0];
    final started = s[0] > 0;
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 6),
      child: Row(children: [
        SizedBox(
          width: 100,
          child: Text(t.$2.toLowerCase(),
              style: LamText.h(15.5, color: started ? LamColors.ink : LamColors.lockedText)),
        ),
        Expanded(child: LamProgressBar(value: pct, height: 14, color: t.$3)),
        const SizedBox(width: 10),
        SizedBox(
          width: 74,
          child: Text(
            s[0] == 0 ? 'not started' : '${s[1]}/${s[0]} · ${(pct * 100).round()}%',
            textAlign: TextAlign.right,
            style: LamText.b(12, weight: FontWeight.w800, color: started ? LamColors.ink : LamColors.lockedText),
          ),
        ),
      ]),
    );
  }

  Widget _weekBars(_Log log) {
    final days = [
      for (var i = 6; i >= 0; i--) DateTime.now().subtract(Duration(days: i)),
    ];
    final counts = [
      for (final d in days) log.where((e) => _sameDay(_day(e), d)).length,
    ];
    final maxC = counts.fold<int>(1, (a, b) => b > a ? b : a);
    return SizedBox(
      height: 150,
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceAround,
        crossAxisAlignment: CrossAxisAlignment.end,
        children: [
          for (var i = 0; i < 7; i++)
            Column(mainAxisAlignment: MainAxisAlignment.end, children: [
              Text(counts[i] == 0 ? '' : '${counts[i]}', style: LamText.h(13)),
              const SizedBox(height: 4),
              TweenAnimationBuilder<double>(
                tween: Tween(begin: 0, end: 4 + counts[i] / maxC * 92),
                duration: Duration(milliseconds: 500 + i * 100),
                curve: Curves.easeOutBack,
                builder: (context, h, _) => Container(
                  width: 30,
                  height: h < 0 ? 0.0 : h,
                  decoration: BoxDecoration(
                    color: counts[i] == 0
                        ? LamColors.locked
                        : (i == 6 ? LamColors.yellow : const Color(0xFFBFE3F7)),
                    borderRadius: const BorderRadius.vertical(
                        top: Radius.circular(10), bottom: Radius.circular(3)),
                    border: Border.all(color: LamColors.ink, width: 2.2),
                  ),
                ),
              ),
              const SizedBox(height: 4),
              Text('MTWTFSS'[days[i].weekday - 1].toLowerCase(),
                  style: LamText.h(14, color: i == 6 ? LamColors.ink : const Color(0xFF7A746A))),
            ]),
        ],
      ),
    );
  }

  String _insight(_Log log) {
    String? weak;
    var low = .8;
    for (final t in _topics) {
      final s = _stats(log, t.$1);
      if (s[0] >= 3 && s[1] / s[0] < low) {
        low = s[1] / s[0];
        weak = t.$2;
      }
    }
    return weak == null
        ? '🌟 No weak spots yet. Keep answering to unlock insights!'
        : '💡 Focus on $weak: only ${(low * 100).round()}% correct so far.';
  }

  @override
  Widget build(BuildContext context) {
    return MeadowScaffold(
      title: 'my stats',
      subtitle: 'how you are doing',
      showStats: true,
      hills: .22,
      flowers: 10,
      seed: 111,
      body: FutureBuilder<void>(
        future: Analytics.load(),
        builder: (context, snap) {
          if (snap.connectionState != ConnectionState.done) {
            return const Center(child: CircularProgressIndicator());
          }
          final log = Analytics.log;
          if (log.isEmpty) {
            return Center(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: LamCard(
                  child: Column(mainAxisSize: MainAxisSize.min, children: [
                    const HubIconArt(HubIcon.stats, width: 96),
                    const SizedBox(height: 12),
                    Text('No answers recorded yet.\nPlay a Master quiz and\ncome back to see your stats!',
                        textAlign: TextAlign.center, style: LamText.h(19, weight: FontWeight.w700).copyWith(height: 1.3)),
                  ]),
                ),
              ),
            );
          }
          final right = log.where((e) => e['c'] == true).length;
          final active = log
              .map((e) => _day(e))
              .map((d) => '${d.year}-${d.month}-${d.day}')
              .toSet()
              .length;
          return ListView(padding: const EdgeInsets.fromLTRB(12, 8, 12, 32), children: [
            Row(children: [
              _tile(LamColors.blue, '${log.length}', 'Answered'),
              _tile(LamColors.green, '${(right / log.length * 100).round()}%', 'Accuracy'),
              _tile(LamColors.orange, '$active', 'Active days'),
            ]),
            _card('Accuracy by topic', Column(children: [
              for (final t in _topics) _topicRow(t, log),
            ])),
            _card('Answers in the last 7 days', _weekBars(log)),
            LamCard(
              margin: const EdgeInsets.only(top: 14),
              color: const Color(0xFFFFF4CC),
              child: Row(children: [
                const Icon(Icons.star_rounded, size: 40, color: LamColors.yellowDeep),
                const SizedBox(width: 12),
                Expanded(child: Text(_insight(log), style: LamText.b(15, weight: FontWeight.w700))),
              ]),
            ),
            const SizedBox(height: 18),
            Row(
              crossAxisAlignment: CrossAxisAlignment.end,
              children: [
                const MrLamFigure(width: 92),
                const SizedBox(width: 6),
                const Expanded(
                  child: Padding(
                    padding: EdgeInsets.only(bottom: 60),
                    child: LamBubble("numbers don't lie. well, except floating points.", fontSize: 15),
                  ),
                ),
              ],
            ),
          ]);
        },
      ),
    );
  }
}
