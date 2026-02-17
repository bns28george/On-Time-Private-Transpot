import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  Linking,
  Platform,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../../context/AuthContext';

const API_URL = process.env.EXPO_PUBLIC_BACKEND_URL;

interface Trip {
  id: string;
  pickup_address: string;
  dropoff_address: string;
  stops: { address: string; order: number }[];
  pickup_time: string;
  assigned_driver_id: string | null;
  driver_name: string | null;
  driver_earnings: number;
  distance_miles: number | null;
  estimated_time_minutes: number | null;
  status: string;
  gps_start: { latitude: number; longitude: number; timestamp: string } | null;
  gps_end: { latitude: number; longitude: number; timestamp: string } | null;
  notes: string | null;
}

const STATUS_COLORS: Record<string, string> = {
  pending: '#f39c12',
  assigned: '#3498db',
  accepted: '#9b59b6',
  in_progress: '#e67e22',
  completed: '#27ae60',
  cancelled: '#e74c3c',
};

const STATUS_LABELS: Record<string, string> = {
  pending: 'Pendiente',
  assigned: 'Asignado',
  accepted: 'Aceptado',
  in_progress: 'En Progreso',
  completed: 'Completado',
  cancelled: 'Cancelado',
};

export default function TripDetailScreen() {
  const { id } = useLocalSearchParams();
  const [trip, setTrip] = useState<Trip | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const { token } = useAuth();
  const router = useRouter();

  useEffect(() => {
    fetchTrip();
  }, [id]);

  const fetchTrip = async () => {
    try {
      const response = await fetch(`${API_URL}/api/trips/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (response.ok) {
        const data = await response.json();
        setTrip(data);
      }
    } catch (error) {
      console.error('Error fetching trip:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const formatDateTime = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('es-ES', {
      weekday: 'long',
      day: '2-digit',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const openInWaze = async (address: string) => {
    const url = `https://waze.com/ul?q=${encodeURIComponent(address)}&navigate=yes`;
    const canOpen = await Linking.canOpenURL(url);
    if (canOpen) {
      await Linking.openURL(url);
    } else {
      // Fallback to browser
      await Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`);
    }
  };

  const openGPSInMaps = async (lat: number, lng: number, label: string) => {
    const url = Platform.select({
      ios: `maps:?q=${label}&ll=${lat},${lng}`,
      android: `geo:${lat},${lng}?q=${lat},${lng}(${label})`,
      default: `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`,
    });
    await Linking.openURL(url as string);
  };

  const cancelTrip = async () => {
    Alert.alert(
      'Cancelar Viaje',
      '¿Estás seguro de que deseas cancelar este viaje?',
      [
        { text: 'No', style: 'cancel' },
        {
          text: 'Sí, Cancelar',
          style: 'destructive',
          onPress: async () => {
            try {
              const response = await fetch(`${API_URL}/api/trips/${id}/status`, {
                method: 'PUT',
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({ status: 'cancelled' }),
              });
              if (response.ok) {
                fetchTrip();
              }
            } catch (error) {
              Alert.alert('Error', 'No se pudo cancelar el viaje');
            }
          },
        },
      ]
    );
  };

  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#4facfe" />
      </View>
    );
  }

  if (!trip) {
    return (
      <View style={styles.loadingContainer}>
        <Text style={styles.errorText}>Viaje no encontrado</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={24} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Detalle del Viaje</Text>
        <TouchableOpacity onPress={() => router.push(`/admin/trip/edit/${trip.id}`)}>
          <Ionicons name="create-outline" size={24} color="#4facfe" />
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.statusSection}>
          <View
            style={[
              styles.statusBadge,
              { backgroundColor: STATUS_COLORS[trip.status] || '#888' },
            ]}
          >
            <Text style={styles.statusText}>{STATUS_LABELS[trip.status] || trip.status}</Text>
          </View>
          <Text style={styles.earningsText}>${trip.driver_earnings.toFixed(2)}</Text>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Ruta</Text>

          <TouchableOpacity
            style={styles.addressCard}
            onPress={() => openInWaze(trip.pickup_address)}
          >
            <View style={styles.addressIcon}>
              <Ionicons name="location" size={24} color="#27ae60" />
            </View>
            <View style={styles.addressContent}>
              <Text style={styles.addressLabel}>Recogida</Text>
              <Text style={styles.addressText}>{trip.pickup_address}</Text>
            </View>
            <Ionicons name="navigate" size={20} color="#4facfe" />
          </TouchableOpacity>

          {trip.stops.map((stop, index) => (
            <TouchableOpacity
              key={index}
              style={styles.addressCard}
              onPress={() => openInWaze(stop.address)}
            >
              <View style={styles.addressIcon}>
                <Ionicons name="ellipse" size={16} color="#f39c12" />
              </View>
              <View style={styles.addressContent}>
                <Text style={styles.addressLabel}>Parada {stop.order}</Text>
                <Text style={styles.addressText}>{stop.address}</Text>
              </View>
              <Ionicons name="navigate" size={20} color="#4facfe" />
            </TouchableOpacity>
          ))}

          <TouchableOpacity
            style={styles.addressCard}
            onPress={() => openInWaze(trip.dropoff_address)}
          >
            <View style={styles.addressIcon}>
              <Ionicons name="flag" size={24} color="#e74c3c" />
            </View>
            <View style={styles.addressContent}>
              <Text style={styles.addressLabel}>Dejada</Text>
              <Text style={styles.addressText}>{trip.dropoff_address}</Text>
            </View>
            <Ionicons name="navigate" size={20} color="#4facfe" />
          </TouchableOpacity>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Información</Text>

          <View style={styles.infoGrid}>
            <View style={styles.infoItem}>
              <Ionicons name="time" size={22} color="#4facfe" />
              <Text style={styles.infoLabel}>Hora de Recogida</Text>
              <Text style={styles.infoValue}>{formatDateTime(trip.pickup_time)}</Text>
            </View>

            <View style={styles.infoItem}>
              <Ionicons name="person" size={22} color="#4facfe" />
              <Text style={styles.infoLabel}>Chofer</Text>
              <Text style={styles.infoValue}>{trip.driver_name || 'Sin asignar'}</Text>
            </View>

            {trip.distance_miles && (
              <View style={styles.infoItem}>
                <Ionicons name="speedometer" size={22} color="#4facfe" />
                <Text style={styles.infoLabel}>Distancia</Text>
                <Text style={styles.infoValue}>{trip.distance_miles} millas</Text>
              </View>
            )}

            {trip.estimated_time_minutes && (
              <View style={styles.infoItem}>
                <Ionicons name="hourglass" size={22} color="#4facfe" />
                <Text style={styles.infoLabel}>Tiempo Estimado</Text>
                <Text style={styles.infoValue}>{trip.estimated_time_minutes} min</Text>
              </View>
            )}
          </View>

          {trip.notes && (
            <View style={styles.notesCard}>
              <Text style={styles.notesLabel}>Notas</Text>
              <Text style={styles.notesText}>{trip.notes}</Text>
            </View>
          )}
        </View>

        {(trip.gps_start || trip.gps_end) && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Prueba GPS</Text>

            {trip.gps_start && (
              <TouchableOpacity
                style={styles.gpsCard}
                onPress={() =>
                  openGPSInMaps(trip.gps_start!.latitude, trip.gps_start!.longitude, 'Inicio')
                }
              >
                <View style={styles.gpsIndicator}>
                  <Ionicons name="play-circle" size={28} color="#27ae60" />
                </View>
                <View style={styles.gpsContent}>
                  <Text style={styles.gpsLabel}>Inicio del Viaje</Text>
                  <Text style={styles.gpsCoords}>
                    {trip.gps_start.latitude.toFixed(6)}, {trip.gps_start.longitude.toFixed(6)}
                  </Text>
                  <Text style={styles.gpsTimestamp}>
                    {new Date(trip.gps_start.timestamp).toLocaleString('es-ES')}
                  </Text>
                </View>
                <Ionicons name="map" size={20} color="#4facfe" />
              </TouchableOpacity>
            )}

            {trip.gps_end && (
              <TouchableOpacity
                style={styles.gpsCard}
                onPress={() =>
                  openGPSInMaps(trip.gps_end!.latitude, trip.gps_end!.longitude, 'Fin')
                }
              >
                <View style={styles.gpsIndicator}>
                  <Ionicons name="stop-circle" size={28} color="#e74c3c" />
                </View>
                <View style={styles.gpsContent}>
                  <Text style={styles.gpsLabel}>Fin del Viaje</Text>
                  <Text style={styles.gpsCoords}>
                    {trip.gps_end.latitude.toFixed(6)}, {trip.gps_end.longitude.toFixed(6)}
                  </Text>
                  <Text style={styles.gpsTimestamp}>
                    {new Date(trip.gps_end.timestamp).toLocaleString('es-ES')}
                  </Text>
                </View>
                <Ionicons name="map" size={20} color="#4facfe" />
              </TouchableOpacity>
            )}
          </View>
        )}

        {trip.status !== 'completed' && trip.status !== 'cancelled' && (
          <TouchableOpacity style={styles.cancelButton} onPress={cancelTrip}>
            <Ionicons name="close-circle" size={22} color="#e74c3c" />
            <Text style={styles.cancelButtonText}>Cancelar Viaje</Text>
          </TouchableOpacity>
        )}

        <View style={{ height: 40 }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#1a1a2e',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#1a1a2e',
  },
  errorText: {
    color: '#e74c3c',
    fontSize: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 60,
    paddingBottom: 16,
    backgroundColor: '#16213e',
  },
  headerTitle: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
  },
  content: {
    flex: 1,
    padding: 16,
  },
  statusSection: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 24,
  },
  statusBadge: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
  },
  statusText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  earningsText: {
    color: '#27ae60',
    fontSize: 28,
    fontWeight: 'bold',
  },
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    color: '#4facfe',
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 12,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  addressCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#16213e',
    borderRadius: 12,
    padding: 16,
    marginBottom: 8,
  },
  addressIcon: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  addressContent: {
    flex: 1,
    marginLeft: 8,
  },
  addressLabel: {
    color: '#888',
    fontSize: 12,
    marginBottom: 4,
  },
  addressText: {
    color: '#fff',
    fontSize: 15,
  },
  infoGrid: {
    gap: 12,
  },
  infoItem: {
    backgroundColor: '#16213e',
    borderRadius: 12,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  infoLabel: {
    color: '#888',
    fontSize: 13,
    flex: 1,
  },
  infoValue: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '500',
  },
  notesCard: {
    backgroundColor: '#16213e',
    borderRadius: 12,
    padding: 16,
    marginTop: 12,
  },
  notesLabel: {
    color: '#888',
    fontSize: 12,
    marginBottom: 8,
  },
  notesText: {
    color: '#fff',
    fontSize: 14,
    lineHeight: 20,
  },
  gpsCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#16213e',
    borderRadius: 12,
    padding: 16,
    marginBottom: 8,
  },
  gpsIndicator: {
    marginRight: 12,
  },
  gpsContent: {
    flex: 1,
  },
  gpsLabel: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '500',
  },
  gpsCoords: {
    color: '#888',
    fontSize: 12,
    marginTop: 4,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
  gpsTimestamp: {
    color: '#666',
    fontSize: 11,
    marginTop: 4,
  },
  cancelButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(231, 76, 60, 0.1)',
    borderRadius: 12,
    padding: 16,
    gap: 8,
    marginTop: 16,
  },
  cancelButtonText: {
    color: '#e74c3c',
    fontSize: 16,
    fontWeight: '600',
  },
});
