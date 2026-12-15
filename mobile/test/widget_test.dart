// Pruebas unitarias de formatos, etiquetas y modelos (no requieren la API).
// Nota: este archivo existe también para que `flutter create .` no genere la prueba
// de ejemplo (que haría referencia a una clase MyApp inexistente).
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:vittoria_athlete/config.dart';
import 'package:vittoria_athlete/core/api_client.dart';
import 'package:vittoria_athlete/core/format.dart';
import 'package:vittoria_athlete/core/labels.dart';
import 'package:vittoria_athlete/models/models.dart';

void main() {
  setUpAll(() async => initializeDateFormatting('es_MX'));

  group('Fmt', () {
    test('clock y parseClock son inversos', () {
      expect(Fmt.clock(765), '12:45');
      expect(Fmt.clock(3723), '1:02:03');
      expect(Fmt.parseClock('12:45'), 765);
      expect(Fmt.parseClock('1:02:03'), 3723);
      expect(Fmt.parseClock('abc'), isNull);
    });

    test('time convierte a 12 horas', () {
      expect(Fmt.time('07:00:00'), '7:00 am');
      expect(Fmt.time('19:30:00'), '7:30 pm');
      expect(Fmt.time('12:00:00'), '12:00 pm');
      expect(Fmt.time('00:15:00'), '12:15 am');
    });

    test('isoDate y parseDate', () {
      expect(Fmt.isoDate(DateTime(2026, 3, 5)), '2026-03-05');
      expect(Fmt.parseDate('2026-12-08'), DateTime(2026, 12, 8));
      expect(Fmt.parseDate(null), isNull);
    });

    test('signed usa el signo menos tipográfico', () {
      expect(Fmt.signed(1.2), '+1.2');
      expect(Fmt.signed(-0.8), '−0.8');
      expect(Fmt.signed(0), '0');
    });

    test('prValue', () {
      expect(Fmt.prValue(100, 'kg'), '100 kg');
      expect(Fmt.prValue(90, 'kg', 3), '90 kg × 3');
      expect(Fmt.prValue(25, 'reps'), '25 reps');
    });
  });

  test('Labels.of devuelve la clave si no hay traducción', () {
    expect(Labels.of(Labels.paymentStatus, 'Paid'), 'Pagado');
    expect(Labels.of(Labels.paymentStatus, 'Desconocido'), 'Desconocido');
    expect(Labels.of(Labels.paymentStatus, null), '—');
  });

  test('ApiClient.qs ignora nulos y vacíos y codifica valores', () {
    expect(ApiClient.qs({'from': '2026-12-08', 'to': null, 'q': ''}), '?from=2026-12-08');
    expect(ApiClient.qs({'q': 'a b&c'}), '?q=a+b%26c');
    expect(ApiClient.qs({}), '');
  });

  test('AppConfig.resolveUrl', () {
    expect(AppConfig.resolveUrl(null), isNull);
    expect(AppConfig.resolveUrl('https://cdn.x/y.jpg'), 'https://cdn.x/y.jpg');
    expect(AppConfig.resolveUrl('/promos/a.jpg'), '${AppConfig.apiUrl}/promos/a.jpg');
  });

  test('AppConfig cambia de servidor y vuelve al original', () {
    expect(AppConfig.normalizeServerUrl('  algo.trycloudflare.com/ '), 'https://algo.trycloudflare.com');
    expect(AppConfig.normalizeServerUrl('http://192.168.1.5:5080//'), 'http://192.168.1.5:5080');
    expect(AppConfig.normalizeServerUrl(''), isNull);
    expect(AppConfig.normalizeServerUrl('https://'), isNull);

    AppConfig.setServerOverride('https://otro.ejemplo.com/');
    expect(AppConfig.apiUrl, 'https://otro.ejemplo.com');
    expect(AppConfig.resolveUrl('/api/files/x.jpg'), 'https://otro.ejemplo.com/api/files/x.jpg');

    AppConfig.setServerOverride(null);
    expect(AppConfig.hasServerOverride, isFalse);
    expect(AppConfig.apiUrl, AppConfig.compiledApiUrl);
  });

  group('Modelos', () {
    test('Wod con resultado propio', () {
      final w = Wod.fromJson({
        'id': 'w1',
        'date': '2026-12-08',
        'name': 'Fran',
        'type': 'Metcon',
        'description': '21-15-9',
        'timeCapMinutes': 10,
        'level': 'All',
        'scoreType': 'ForTime',
        'aiGenerated': false,
        'resultsCount': 3,
        'myResult': {
          'id': 'r1',
          'wodId': 'w1',
          'athleteId': 'a1',
          'athleteName': 'Carlos',
          'timeSeconds': 245,
          'division': 'RX',
          'score': '4:05',
          'rank': 1,
        },
      });
      expect(w.myResult?.score, '4:05');
      expect(w.myResult?.timeSeconds, 245);
      expect(w.timeCapMinutes, 10);
    });

    test('ClassSession calcula cupo y reserva activa', () {
      final s = ClassSession.fromJson({
        'id': 's1',
        'date': '2026-12-08',
        'startTime': '07:00:00',
        'endTime': '08:00:00',
        'name': 'CrossFit',
        'branchName': 'Matriz',
        'capacity': 12,
        'confirmed': 12,
        'waitlist': 2,
        'status': 'Scheduled',
        'isPast': false,
        'myReservation': {'id': 'r1', 'status': 'Pending', 'waitlistPosition': 1},
      });
      expect(s.isFull, isTrue);
      expect(s.hasActiveReservation, isTrue);
      expect(s.myReservation?.waitlistPosition, 1);
    });

    test('CurrentPr acepta decimales de la API', () {
      final p = CurrentPr.fromJson({
        'exerciseId': 1,
        'exercise': 'Back Squat',
        'category': 'Strength',
        'unit': 'Kg',
        'oneRepMax': 120.5,
        'estimatedOneRepMax': 125,
        'maxReps': null,
        'repMaxes': [
          {'reps': 1, 'value': 120.5, 'achievedOn': '2026-11-02'},
        ],
        'lastAchievedOn': '2026-11-02',
      });
      expect(p.isKg, isTrue);
      expect(p.oneRepMax, 120.5);
      expect(p.repMaxes.single.reps, 1);
    });

    test('AthleteProfile.toUpdateJson conserva los datos no editados', () {
      final p = AthleteProfile.fromJson({
        'id': 'a1',
        'firstName': 'Carlos',
        'lastName': 'Méndez',
        'fullName': 'Carlos Méndez',
        'email': 'carlos@vittoria.test',
        'phone': '4620000000',
        'birthDate': '1995-04-10',
        'gender': 'Male',
        'bloodType': 'O+',
        'heightCm': 175,
        'level': 'Intermediate',
        'checkInCode': 'VCF-A-123',
        'joinedOn': '2025-01-15',
      });
      final body = p.toUpdateJson(phone: '4621111111');
      expect(body['phone'], '4621111111');
      expect(body['birthDate'], '1995-04-10');
      expect(body['gender'], 'Male');
      expect(body['bloodType'], 'O+');
      expect(body['firstName'], 'Carlos');
    });

    test('NewPrInfo.maybe', () {
      expect(NewPrInfo.maybe(null), isNull);
      final pr = NewPrInfo.maybe({'exercise': 'Deadlift', 'reps': 1, 'value': 160, 'previousValue': 150, 'unit': 'Kg'});
      expect(pr?.unit, 'kg');
      expect(pr?.value, 160);
    });
  });
}
