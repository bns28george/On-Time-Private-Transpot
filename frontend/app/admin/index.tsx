import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../context/AuthContext';
import { useIsFocused } from '@react-navigation/native';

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

export default function AdminTripsScreen() {
  const [trips, setTrips] = useState<Trip[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const { token } = useAuth();
  const router = useRouter();

  const fetchTrips = async () => {
    try {
      const response = await fetch(`${API_URL}/api/trips`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (response.ok) {
        const data = await response.json();
        setTrips(data);
      }
    } catch (error) {
      console.error('Error fetching trips:', error);
    } finally {
      setIsLoading(false);
      setRefreshing(false);
    }
  };

  const isFocused = useIsFocused();

  useEffect(() => {
    if (isFocused) {
      fetchTrips();
    }
  }, [token, isFocused]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchTrips();
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('es-ES', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const deleteTrip = async (tripId: string) => {
    Alert.alert(
      'Eliminar Viaje',
      '¿Estás seguro de que deseas eliminar este viaje?',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: async () => {
            try {
              const response = await fetch(`${API_URL}/api/trips/${tripId}`, {
                method: 'DELETE',
                headers: { Authorization: `Bearer ${token}` },
              });
              if (response.ok) {
                setTrips(trips.filter((t) => t.id !== tripId));
              }
            } catch (error) {
              Alert.alert('Error', 'No se pudo eliminar el viaje');
            }
          },
        },
      ]
    );
  };

  const renderTrip = ({ item }: { item: Trip }) => (
    <TouchableOpacity
      style={styles.tripCard}
      onPress={() => router.push(`/admin/trip/${item.id}`)}
    >
      <View style={styles.tripHeader}>
        <View
          style={[
            styles.statusBadge,
            { backgroundColor: STATUS_COLORS[item.status] || '#888' },
          ]}
        >
          <Text style={styles.statusText}>{STATUS_LABELS[item.status] || item.status}</Text>
        </View>
        <TouchableOpacity onPress={() => deleteTrip(item.id)}>
          <Ionicons name="trash-outline" size={20} color="#e74c3c" />
        </TouchableOpacity>
      </View>

      <View style={styles.addressContainer}>
        <View style={styles.addressRow}>
          <Ionicons name="location" size={18} color="#27ae60" />
          <Text style={styles.addressText} numberOfLines={1}>
            {item.pickup_address}
          </Text>
        </View>
        {item.stops.length > 0 && (
          <View style={styles.stopsIndicator}>
            <Ionicons name="ellipsis-vertical" size={14} color="#888" />
            <Text style={styles.stopsText}>{item.stops.length} parada(s)</Text>
          </View>
        )}
        <View style={styles.addressRow}>
          <Ionicons name="flag" size={18} color="#e74c3c" />
          <Text style={styles.addressText} numberOfLines={1}>
            {item.dropoff_address}
          </Text>
        </View>
      </View>

      <View style={styles.tripInfo}>
        <View style={styles.infoItem}>
          <Ionicons name="time" size={16} color="#4facfe" />
          <Text style={styles.infoText}>{formatDate(item.pickup_time)}</Text>
        </View>
        <View style={styles.infoItem}>
          <Ionicons name="person" size={16} color="#4facfe" />
          <Text style={styles.infoText}>{item.driver_name || 'Sin asignar'}</Text>
        </View>
      </View>

      <View style={styles.tripFooter}>
        <Text style={styles.earningsText}>${item.driver_earnings.toFixed(2)}</Text>
        {item.distance_miles && (
          <Text style={styles.distanceText}>{item.distance_miles} mi</Text>
        )}
        {item.gps_start && item.gps_end && (
          <View style={styles.gpsIndicator}>
            <Ionicons name="checkmark-circle" size={16} color="#27ae60" />
            <Text style={styles.gpsText}>GPS</Text>
          </View>
        )}
      </View>
    </TouchableOpacity>
  );

  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#4facfe" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <FlatList
        data={trips}
        renderItem={renderTrip}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#4facfe" />
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Ionicons name="car-outline" size={64} color="#888" />
            <Text style={styles.emptyText}>No hay viajes programados</Text>
          </View>
        }
      />
      <TouchableOpacity
        style={styles.fab}
        onPress={() => router.push('/admin/trip/new')}
      >
        <Ionicons name="add" size={28} color="#fff" />
      </TouchableOpacity>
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
  listContent: {
    padding: 16,
    paddingBottom: 100,
  },
  tripCard: {
    backgroundColor: '#16213e',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
  },
  tripHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
  },
  addressContainer: {
    marginBottom: 12,
  },
  addressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginVertical: 4,
  },
  addressText: {
    color: '#fff',
    fontSize: 14,
    flex: 1,
  },
  stopsIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 26,
    gap: 4,
  },
  stopsText: {
    color: '#888',
    fontSize: 12,
  },
  tripInfo: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#0f3460',
  },
  infoItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  infoText: {
    color: '#aaa',
    fontSize: 13,
  },
  tripFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  earningsText: {
    color: '#27ae60',
    fontSize: 18,
    fontWeight: 'bold',
  },
  distanceText: {
    color: '#888',
    fontSize: 14,
  },
  gpsIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  gpsText: {
    color: '#27ae60',
    fontSize: 12,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingTop: 100,
  },
  emptyText: {
    color: '#888',
    fontSize: 16,
    marginTop: 16,
  },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 20,
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#4facfe',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#4facfe',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
});
