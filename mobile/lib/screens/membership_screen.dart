import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../core/api_client.dart';
import '../core/format.dart';
import '../core/labels.dart';
import '../models/models.dart';
import '../theme.dart';
import '../widgets/checkout.dart';
import '../widgets/common.dart';
import 'payments_screen.dart';

class _MembershipData {
  _MembershipData(this.current, this.plans, this.providers);
  final MembershipBrief? current;
  final List<Plan> plans;
  final Providers providers;
}

/// Membresía actual y compra/renovación de planes en línea.
class MembershipScreen extends StatefulWidget {
  const MembershipScreen({super.key});

  @override
  State<MembershipScreen> createState() => _MembershipScreenState();
}

class _MembershipScreenState extends State<MembershipScreen> with WidgetsBindingObserver {
  int _version = 0;
  String? _buying;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  // Al volver del navegador (checkout) se recarga para mostrar la membresía activada.
  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed && mounted) setState(() => _version++);
  }

  Future<void> _buy(Plan plan, Providers providers) async {
    final provider = await chooseProvider(context, providers);
    if (provider == null || !mounted) return;
    setState(() => _buying = plan.id);
    try {
      final res = await context.read<ApiClient>().post('/api/payments/purchase', {'planId': plan.id, 'provider': provider}) as Json;
      final url = (res['checkout'] as Json?)?['url'] as String?;
      if (!mounted) return;
      if (url == null) {
        showError(context, ApiException(0, 'No se recibió el enlace de pago.'));
      } else {
        await openCheckout(context, url);
      }
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _buying = null);
    }
  }

  @override
  Widget build(BuildContext context) {
    final api = context.read<ApiClient>();
    return Scaffold(
      appBar: AppBar(
        title: const Text('Membresía'),
        actions: [
          IconButton(
            tooltip: 'Mis pagos',
            icon: const Icon(Icons.receipt_long_outlined),
            onPressed: () => Navigator.push(context, MaterialPageRoute<void>(builder: (_) => const PaymentsScreen())),
          ),
        ],
      ),
      body: AsyncView<_MembershipData>(
        key: ValueKey(_version),
        load: () async {
          final r = await Future.wait([
            api.get('/api/memberships/current'),
            api.getList('/api/plans', Plan.fromJson),
            api.getObject('/api/payments/providers', Providers.fromJson),
          ]);
          final current = r[0] is Map<String, dynamic> ? MembershipBrief.fromJson(r[0] as Json) : null;
          return _MembershipData(current, r[1] as List<Plan>, r[2] as Providers);
        },
        builder: (context, d, reload) {
          final online = d.providers.stripe || d.providers.mercadoPago;
          final plans = [...d.plans]..sort((a, b) => a.durationMonths.compareTo(b.durationMonths));
          return RefreshIndicator(
            onRefresh: reload,
            child: ListView(
              padding: const EdgeInsets.fromLTRB(16, 4, 16, 28),
              children: [
                _CurrentCard(m: d.current),
                SectionTitle(d.current == null ? 'Elige tu plan' : 'Renovar o cambiar de plan'),
                if (!online) ...[const PayAtFrontDeskNote(), const SizedBox(height: 12)],
                if (plans.isEmpty) const Card(child: EmptyView(icon: Icons.card_membership, title: 'No hay planes disponibles por ahora.')),
                for (final p in plans)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 12),
                    child: _PlanCard(
                      plan: p,
                      cheapestMonthly: plans.map((x) => x.monthlyEquivalent).reduce((a, b) => a < b ? a : b),
                      busy: _buying == p.id,
                      onBuy: online && _buying == null ? () => _buy(p, d.providers) : null,
                    ),
                  ),
                if (d.current != null)
                  const Padding(
                    padding: EdgeInsets.only(top: 4),
                    child: Text(
                      'Si compras mientras tu membresía sigue vigente, el nuevo periodo empieza cuando termine el actual.',
                      style: TextStyle(fontSize: 12, color: VColors.textMuted),
                    ),
                  ),
              ],
            ),
          );
        },
      ),
    );
  }
}

class _CurrentCard extends StatelessWidget {
  const _CurrentCard({required this.m});
  final MembershipBrief? m;

  @override
  Widget build(BuildContext context) {
    final ms = m;
    if (ms == null) {
      return const Card(child: EmptyView(icon: Icons.card_membership, title: 'No tienes una membresía activa.', text: 'Elige un plan para seguir entrenando.'));
    }
    final soon = ms.daysLeft <= 7;
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            const Text('MEMBRESÍA ACTUAL', style: TextStyle(fontSize: 11, letterSpacing: 1.1, color: VColors.textSecondary)),
            const Spacer(),
            StatusChip(
              label: Labels.of(Labels.membershipStatus, ms.status),
              tone: ms.status == 'Active' ? Tone.good : Tone.warning,
              icon: ms.status == 'Active' ? Icons.verified : Icons.schedule,
            ),
          ]),
          const SizedBox(height: 6),
          Text(ms.plan, style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w800, color: Colors.white)),
          const SizedBox(height: 4),
          Text('Del ${Fmt.date(ms.startDate)} al ${Fmt.date(ms.endDate)}', style: const TextStyle(color: VColors.textSecondary)),
          const SizedBox(height: 12),
          Meter(value: ms.daysLeft, max: 30, color: soon ? VColors.warning : VColors.brand),
          const SizedBox(height: 6),
          Row(children: [
            if (soon) const Icon(Icons.warning_amber_rounded, size: 14, color: VColors.warning),
            if (soon) const SizedBox(width: 4),
            Text('${ms.daysLeft} días restantes', style: TextStyle(fontSize: 12, color: soon ? VColors.warning : VColors.textSecondary)),
            const Spacer(),
            if (ms.includesNutrition) const StatusChip(label: 'Incluye nutrición', tone: Tone.info, icon: Icons.restaurant),
          ]),
        ]),
      ),
    );
  }
}

class _PlanCard extends StatelessWidget {
  const _PlanCard({required this.plan, required this.cheapestMonthly, required this.busy, required this.onBuy});
  final Plan plan;
  final double cheapestMonthly;
  final bool busy;
  final VoidCallback? onBuy;

  @override
  Widget build(BuildContext context) {
    final best = plan.durationMonths > 1 && plan.monthlyEquivalent <= cheapestMonthly;
    return Card(
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16), side: BorderSide(color: best ? VColors.brand : VColors.ink700)),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            Expanded(child: Text(plan.name.toUpperCase(), style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16, color: Colors.white))),
            if (best) const StatusChip(label: 'Mejor precio', tone: Tone.brand, icon: Icons.star),
          ]),
          const SizedBox(height: 2),
          Text(Labels.of(Labels.period, plan.period), style: const TextStyle(color: VColors.textSecondary)),
          const SizedBox(height: 10),
          Row(crossAxisAlignment: CrossAxisAlignment.baseline, textBaseline: TextBaseline.alphabetic, children: [
            Text(Fmt.money(plan.price), style: const TextStyle(fontSize: 28, fontWeight: FontWeight.w900, color: VColors.brand)),
            const SizedBox(width: 6),
            Text(plan.currency, style: const TextStyle(color: VColors.textSecondary)),
          ]),
          if (plan.durationMonths > 1)
            Text('Equivale a ${Fmt.money(plan.monthlyEquivalent)} al mes', style: const TextStyle(fontSize: 12, color: VColors.textMuted)),
          if (plan.description != null) ...[
            const SizedBox(height: 8),
            Text(plan.description!, style: const TextStyle(color: VColors.textSecondary)),
          ],
          if (plan.benefits.isNotEmpty || plan.includesNutrition) ...[
            const SizedBox(height: 10),
            for (final b in [...plan.benefits, if (plan.includesNutrition && !plan.benefits.any((x) => x.toLowerCase().contains('nutri'))) 'Seguimiento nutricional'])
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 2),
                child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  const Icon(Icons.check, size: 16, color: VColors.goodText),
                  const SizedBox(width: 6),
                  Expanded(child: Text(b, style: const TextStyle(fontSize: 13, color: VColors.textPrimary))),
                ]),
              ),
          ],
          const SizedBox(height: 14),
          SizedBox(
            width: double.infinity,
            child: FilledButton(
              onPressed: onBuy,
              child: busy
                  ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2.5, color: VColors.onBrand))
                  : const Text('Pagar en línea'),
            ),
          ),
        ]),
      ),
    );
  }
}
