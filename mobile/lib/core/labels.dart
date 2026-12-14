/// Etiquetas en español de los valores que envía la API (enums como texto).
class Labels {
  static const wodType = {
    'Strength': 'Fuerza',
    'Metcon': 'Metcon',
    'Gymnastics': 'Gimnasia',
    'Weightlifting': 'Halterofilia',
    'Endurance': 'Resistencia',
    'Mobility': 'Movilidad',
  };

  static const wodLevel = {'All': 'Todos los niveles', 'Beginner': 'Principiante', 'Intermediate': 'Intermedio', 'Advanced': 'Avanzado'};

  static const scoreType = {'ForTime': 'For Time', 'Amrap': 'AMRAP', 'Reps': 'Repeticiones', 'Load': 'Carga', 'None': 'Sin puntaje'};

  static const level = {'Beginner': 'Principiante', 'Intermediate': 'Intermedio', 'Advanced': 'Avanzado', 'Competitor': 'Competidor'};

  static const period = {'Monthly': 'Mensual', 'Quarterly': 'Trimestral', 'Annual': 'Anual'};

  static const membershipStatus = {'Active': 'Activa', 'Expired': 'Vencida', 'Cancelled': 'Cancelada', 'PendingPayment': 'Pago pendiente'};

  static const paymentStatus = {'Paid': 'Pagado', 'Pending': 'Pendiente', 'Overdue': 'Vencido', 'Cancelled': 'Cancelado'};

  static const reservationStatus = {'Confirmed': 'Confirmada', 'Pending': 'En espera', 'Cancelled': 'Cancelada'};

  static const severity = {'Positive': 'Logro', 'Info': 'Informativa', 'Warning': 'Atención', 'Critical': 'Crítica'};

  static const harvard = {'Excellent': 'Excelente', 'Good': 'Buena', 'Average': 'Promedio', 'LowAverage': 'Bajo promedio', 'Poor': 'Mala'};

  static String of(Map<String, String> map, String? key) => key == null ? '—' : (map[key] ?? key);
}
