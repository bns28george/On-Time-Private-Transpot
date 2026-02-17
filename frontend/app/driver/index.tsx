import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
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
  driver_earnings: number;
  distance_miles: number | null;
  estimated_time_minutes: number | null;
  status: string;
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

export default function DriverTripsScreen() {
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
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const isUpcoming = (dateString: string) => {
    return new Date(dateString) > new Date();
  };

  const renderTrip = ({ item }: { item: Trip }) => (
    <TouchableOpacity
      style={styles.tripCard}
      onPress={() => router.push(`/driver/trip/${item.id}`)}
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
        {isUpcoming(item.pickup_time) && item.status !== 'completed' && item.status !== 'cancelled' && (
          <View style={styles.upcomingBadge}>
            <Ionicons name="time" size={14} color="#f39c12" />
            <Text style={styles.upcomingText}>Próximo</Text>
          </View>
        )}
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
          <Ionicons name="calendar" size={16} color="#4facfe" />
          <Text style={styles.infoText}>{formatDate(item.pickup_time)}</Text>
        </View>
        {item.distance_miles && (
          <View style={styles.infoItem}>
            <Ionicons name="speedometer" size={16} color="#4facfe" />
            <Text style={styles.infoText}>{item.distance_miles} mi</Text>
          </View>
        )}
      </View>

      <View style={styles.tripFooter}>
        <Text style={styles.earningsText}>${item.driver_earnings.toFixed(2)}</Text>
        <Ionicons name="chevron-forward" size={20} color="#888" />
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

  // Separate trips by status
  const activeTrips = trips.filter((t) => !['completed', 'cancelled'].includes(t.status));
  const completedTrips = trips.filter((t) => ['completed', 'cancelled'].includes(t.status));

  return (
    <View style={styles.container}>
      <FlatList
        data={[...activeTrips, ...completedTrips]}
        renderItem={renderTrip}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#4facfe" />
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Ionicons name="car-outline" size={64} color="#888" />
            <Text style={styles.emptyText}>No tienes viajes asignados</Text>
          </View>
        }
      />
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
  upcomingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  upcomingText: {
    color: '#f39c12',
    fontSize: 12,
    fontWeight: '500',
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
    fontSize: 20,
    fontWeight: 'bold',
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
});
