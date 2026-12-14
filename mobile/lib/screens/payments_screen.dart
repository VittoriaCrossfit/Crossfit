import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../core/api_client.dart';
import '../core/format.dart';
import '../models/models.dart';
import '../theme.dart';
import '../widgets/checkout.dart';
import '../widgets/common.dart';

class _PaymentsData {
  _PaymentsData(this.items, this.providers);
  final List<Payment> items;
  final Providers providers;
}

/// Historial de pagos del atleta y pago en línea de los pendientes/vencidos.
class PaymentsScreen extends StatefulWidget {
  const PaymentsScreen({super.key});

  @override
  State<PaymentsScreen> createState() => _PaymentsScreenState();
}

class _PaymentsScreenState extends State<PaymentsScreen> with WidgetsBindingObserver {
  int _version = 0;
  String? _paying;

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

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed && mounted) setState(() => _version++);
  }

  Future<void> _pay(Payment p, Providers providers) async {
    final provider = await chooseProvider(context, providers);
    if (provider == null || !mounted) return;
    setState(() => _paying = p.id);
    try {
      final res = await context.read<ApiClient>().post('/api/payments/${p.id}/checkout', {'provider': provider}) as Json;
      final url = res['url'] as String?;
      if (!mounted) return;
      if (url == null) {
        showError(context, ApiException(0, 'No se recibió el enlace de pago.'));
      } else {
        await openCheckout(context, url);
      }
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _paying = null);
    }
  }

  @override
  Widget build(BuildContext context) {
    final api = context.read<ApiClient>();
    return Scaffold(
      appBar: AppBar(title: const Text('Mis pagos')),
      body: AsyncView<_PaymentsData>(
        key: ValueKey(_version),
        load: () async {
          final r = await Future.wait([
            api.get('/api/payments?pageSize=60'),
            api.getObject('/api/payments/providers', Providers.fromJson),
          ]);
          final paged = r[0] as Json;
          final items = (paged['items'] as List? ?? const []).map((e) => Payment.fromJson(e as Json)).toList();
          return _PaymentsData(items, r[1] as Providers);
        },
        builder: (context, d, reload) {
          final open = d.items.where((p) => p.isOpen).toList();
          final rest = d.items.where((p) => !p.isOpen).toList();
          final online = d.providers.stripe || d.providers.mercadoPago;
          final owed = open.fold<double>(0, (s, p) => s + p.amount);
          return RefreshIndicator(
            onRefresh: reload,
            child: ListView(
              padding: const EdgeInsets.fromLTRB(16, 4, 16, 28),
              children: [
                if (open.isNotEmpty) ...[
                  Card(
                    child: Padding(
                      padding: const EdgeInsets.all(16),
                      child: Row(children: [
                        const Icon(Icons.warning_amber_rounded, color: VColors.warning),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                            Text('Tienes ${open.length} ${open.length == 1 ? 'pago pendiente' : 'pagos pendientes'}', style: const TextStyle(fontWeight: FontWeight.w700)),
                            Text('Total: ${Fmt.money(owed)}', style: const TextStyle(color: VColors.textSecondary)),
                          ]),
                        ),
                      ]),
                    ),
                  ),
                  if (!online) ...[const SizedBox(height: 8), const PayAtFrontDeskNote()],
                  const SectionTitle('Por pagar'),
                  for (final p in open)
                    _PaymentTile(
                      p: p,
                      action: online
                          ? FilledButton(
                              onPressed: _paying == null ? () => _pay(p, d.providers) : null,
                              child: _paying == p.id
                                  ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2.5, color: VColors.onBrand))
                                  : const Text('Pagar'),
                            )
                          : null,
                    ),
                ],
                const SectionTitle('Historial'),
                if (rest.isEmpty)
                  const Card(child: EmptyView(icon: Icons.receipt_long_outlined, title: 'Aún no tienes pagos registrados.'))
                else
                  for (final p in rest) _PaymentTile(p: p),
              ],
            ),
          );
        },
      ),
    );
  }
}

class _PaymentTile extends StatelessWidget {
  const _PaymentTile({required this.p, this.action});
  final Payment p;
  final Widget? action;

  @override
  Widget build(BuildContext context) {
    final when = p.paidAt != null
        ? 'Pagado el ${Fmt.dateTime(p.paidAt)}'
        : (p.dueDate != null ? 'Vence el ${Fmt.date(p.dueDate)}' : 'Creado el ${Fmt.dateTime(p.createdAt)}');
    return Card(
      margin: const EdgeInsets.only(bottom: 10),
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            Expanded(child: Text(p.concept, style: const TextStyle(fontWeight: FontWeight.w600))),
            Text(Fmt.money(p.amount), style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16, color: Colors.white)),
          ]),
          const SizedBox(height: 6),
          Row(children: [
            PaymentStatusChip(p.status),
            const SizedBox(width: 8),
            Expanded(
              child: Text(
                [if (p.methodLabel.isNotEmpty) p.methodLabel, when].join(' · '),
                style: const TextStyle(fontSize: 12, color: VColors.textSecondary),
                overflow: TextOverflow.ellipsis,
              ),
            ),
            if (action != null) ...[const SizedBox(width: 8), action!],
          ]),
        ]),
      ),
    );
  }
}
