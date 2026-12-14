import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../core/api_client.dart';
import '../core/labels.dart';
import '../models/models.dart';
import '../theme.dart';
import 'common.dart';

/// Estado de pago → tono + icono (nunca solo color).
(Tone, IconData) paymentStatusStyle(String status) => switch (status) {
      'Paid' => (Tone.good, Icons.check_circle_outline),
      'Pending' => (Tone.warning, Icons.schedule),
      'Overdue' => (Tone.critical, Icons.error_outline),
      _ => (Tone.neutral, Icons.block),
    };

class PaymentStatusChip extends StatelessWidget {
  const PaymentStatusChip(this.status, {super.key});
  final String status;

  @override
  Widget build(BuildContext context) {
    final (tone, icon) = paymentStatusStyle(status);
    return StatusChip(label: Labels.of(Labels.paymentStatus, status), tone: tone, icon: icon);
  }
}

/// Elige la pasarela: si solo hay una configurada se usa directo; si hay dos, pregunta.
/// Devuelve 'stripe' | 'mercadopago' o null si se canceló o no hay pasarelas.
Future<String?> chooseProvider(BuildContext context, Providers p) async {
  if (p.stripe && !p.mercadoPago) return 'stripe';
  if (p.mercadoPago && !p.stripe) return 'mercadopago';
  if (!p.stripe && !p.mercadoPago) return null;
  return showModalBottomSheet<String>(
    context: context,
    backgroundColor: VColors.ink850,
    shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(20))),
    builder: (ctx) => SafeArea(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 16, 16, 12),
        child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          const Text('¿Cómo quieres pagar?', style: TextStyle(fontSize: 17, fontWeight: FontWeight.w700)),
          const SizedBox(height: 12),
          ListTile(
            leading: const Icon(Icons.credit_card, color: VColors.brand),
            title: const Text('Tarjeta de crédito o débito'),
            subtitle: const Text('Pago seguro con Stripe', style: TextStyle(color: VColors.textSecondary)),
            onTap: () => Navigator.pop(ctx, 'stripe'),
          ),
          ListTile(
            leading: const Icon(Icons.account_balance_wallet_outlined, color: VColors.brand),
            title: const Text('Mercado Pago'),
            subtitle: const Text('Tarjeta, saldo, OXXO o transferencia', style: TextStyle(color: VColors.textSecondary)),
            onTap: () => Navigator.pop(ctx, 'mercadopago'),
          ),
        ]),
      ),
    ),
  );
}

/// Abre el checkout de la pasarela en el navegador del teléfono.
Future<void> openCheckout(BuildContext context, String url) async {
  final uri = Uri.tryParse(url);
  if (uri == null || uri.scheme != 'https') {
    showError(context, ApiException(0, 'Enlace de pago inválido.'));
    return;
  }
  final ok = await launchUrl(uri, mode: LaunchMode.externalApplication);
  if (!context.mounted) return;
  if (ok) {
    showSuccess(context, 'Completa el pago en el navegador. Al regresar a la app verás tu pago actualizado.');
  } else {
    showError(context, ApiException(0, 'No se pudo abrir el navegador.'));
  }
}

class PayAtFrontDeskNote extends StatelessWidget {
  const PayAtFrontDeskNote({super.key});

  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(color: VColors.ink800, borderRadius: BorderRadius.circular(12), border: Border.all(color: VColors.ink700)),
        child: const Row(children: [
          Icon(Icons.storefront_outlined, color: VColors.textSecondary, size: 20),
          SizedBox(width: 10),
          Expanded(
            child: Text('El pago en línea no está disponible por ahora. Puedes pagar en recepción en efectivo, transferencia o tarjeta.',
                style: TextStyle(fontSize: 12, color: VColors.textSecondary)),
          ),
        ]),
      );
}
