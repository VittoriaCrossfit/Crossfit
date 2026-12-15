import 'dart:async';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';

import '../config.dart';
import '../core/api_client.dart';
import '../models/models.dart';
import '../theme.dart';

/// Propaganda del box: promociones activas de la API con el flyer de Vittoria como respaldo.
/// Rota cada 8 s; al tocarla se abre el flyer completo.
class PromoBanner extends StatefulWidget {
  const PromoBanner({super.key, this.height = 180});
  final double height;

  @override
  State<PromoBanner> createState() => _PromoBannerState();
}

class _PromoBannerState extends State<PromoBanner> {
  List<Promotion> _promos = const [];
  final _page = PageController();
  int _index = 0;
  Timer? _timer;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final api = context.read<ApiClient>();
      final list = await api.getList('/api/promotions/active', Promotion.fromJson);
      if (!mounted) return;
      setState(() => _promos = list.where((p) => p.imageUrl != null).toList());
      _startTimer();
    } catch (_) {
      // Sin conexión: se queda el flyer incluido en la app.
    }
  }

  void _startTimer() {
    _timer?.cancel();
    if (_promos.length < 2) return;
    _timer = Timer.periodic(const Duration(seconds: 8), (_) {
      if (!_page.hasClients) return;
      final next = (_index + 1) % _promos.length;
      _page.animateToPage(next, duration: const Duration(milliseconds: 450), curve: Curves.easeOut);
    });
  }

  @override
  void dispose() {
    _timer?.cancel();
    _page.dispose();
    super.dispose();
  }

  Widget _image(String? url, {BoxFit fit = BoxFit.cover}) {
    final src = AppConfig.resolveUrl(url);
    // En el banner se recorta desde arriba: ahí van el logo y el título del flyer.
    final align = fit == BoxFit.cover ? Alignment.topCenter : Alignment.center;
    final asset = Image.asset(AppConfig.defaultPromoAsset, fit: fit, width: double.infinity, alignment: align);
    if (src == null) return asset;
    return Image.network(src, fit: fit, width: double.infinity, alignment: align, errorBuilder: (_, __, ___) => asset);
  }

  void _open(Promotion? promo) {
    showDialog<void>(
      context: context,
      barrierColor: Colors.black87,
      builder: (ctx) => Dialog(
        backgroundColor: Colors.transparent,
        insetPadding: const EdgeInsets.all(16),
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          ClipRRect(
            borderRadius: BorderRadius.circular(16),
            child: InteractiveViewer(child: _image(promo?.imageUrl, fit: BoxFit.contain)),
          ),
          const SizedBox(height: 12),
          if (promo?.description != null)
            Text(promo!.description!, textAlign: TextAlign.center, style: const TextStyle(color: VColors.textPrimary)),
          const SizedBox(height: 8),
          Row(mainAxisAlignment: MainAxisAlignment.center, children: [
            if (_externalLink(promo?.linkUrl) != null)
              FilledButton(
                onPressed: () => launchUrl(_externalLink(promo!.linkUrl)!, mode: LaunchMode.externalApplication),
                child: const Text('Más información'),
              ),
            const SizedBox(width: 8),
            OutlinedButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cerrar')),
          ]),
        ]),
      ),
    );
  }

  /// Solo se abren enlaces externos seguros (https, http, tel, mailto).
  Uri? _externalLink(String? url) {
    if (url == null) return null;
    final u = Uri.tryParse(url.trim());
    if (u == null) return null;
    return const ['https', 'http', 'tel', 'mailto'].contains(u.scheme) ? u : null;
  }

  @override
  Widget build(BuildContext context) {
    final items = _promos.isEmpty ? <Promotion?>[null] : _promos;
    return ClipRRect(
      borderRadius: BorderRadius.circular(18),
      child: SizedBox(
        height: widget.height,
        child: Stack(children: [
          PageView.builder(
            controller: _page,
            itemCount: items.length,
            onPageChanged: (i) => setState(() => _index = i),
            itemBuilder: (_, i) => GestureDetector(
              onTap: () => _open(items[i]),
              child: Semantics(
                button: true,
                label: items[i]?.title ?? 'Flyer de Vittoria CrossFit',
                child: _image(items[i]?.imageUrl),
              ),
            ),
          ),
          Positioned(
            left: 12,
            bottom: 10,
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
              decoration: BoxDecoration(color: Colors.black54, borderRadius: BorderRadius.circular(99)),
              child: const Text('Promoción · toca para ver', style: TextStyle(fontSize: 10, color: Colors.white)),
            ),
          ),
          if (items.length > 1)
            Positioned(
              right: 12,
              bottom: 12,
              child: Row(children: [
                for (var i = 0; i < items.length; i++)
                  Container(
                    margin: const EdgeInsets.only(left: 4),
                    width: i == _index ? 16 : 6,
                    height: 6,
                    decoration: BoxDecoration(color: i == _index ? VColors.brand : Colors.white54, borderRadius: BorderRadius.circular(99)),
                  ),
              ]),
            ),
        ]),
      ),
    );
  }
}
