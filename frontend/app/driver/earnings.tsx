import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../context/AuthContext';

const API_URL = process.env.EXPO_PUBLIC_BACKEND_URL;

interface DriverStats {
  driver_name: string;
  total_earnings: number;
  total_trips: number;
  total_miles: number;
  pending_earnings: number;
  pending_trips: number;
  monthly_breakdown: Array<{
    year: number;
    month: number;
    earnings: number;
    trips: number;
  }>;
}

const MONTH_NAMES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
];

export default function EarningsScreen() {
  const [stats, setStats] = useState<DriverStats | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const { token, user } = useAuth();

  const fetchStats = async () => {
    if (!user) return;
    try {
      const response = await fetch(`${API_URL}/api/stats/driver/${user.id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (response.ok) {
        const data = await response.json();
        setStats(data);
      }
    } catch (error) {
      console.error('Error fetching stats:', error);
    } finally {
      setIsLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    if (token && user) {
      fetchStats();
    }
  }, [token, user]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchStats();
  };

  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#c9a227" />
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#c9a227" />
      }
    >
      {/* Total Earnings Card */}
      <View style={styles.totalCard}>
        <Text style={styles.totalLabel}>Ganancias Totales</Text>
        <Text style={styles.totalValue}>${(stats?.total_earnings || 0).toFixed(2)}</Text>
        <View style={styles.totalDetails}>
          <View style={styles.detailItem}>
            <Ionicons name="car" size={18} color="#c9a227" />
            <Text style={styles.detailText}>{stats?.total_trips || 0} viajes</Text>
          </View>
          <View style={styles.detailItem}>
            <Ionicons name="speedometer" size={18} color="#c9a227" />
            <Text style={styles.detailText}>{(stats?.total_miles || 0).toFixed(1)} millas</Text>
          </View>
        </View>
      </View>

      {/* Pending Earnings */}
      {(stats?.pending_trips || 0) > 0 && (
        <View style={styles.pendingCard}>
          <View style={styles.pendingHeader}>
            <Ionicons name="time" size={20} color="#f39c12" />
            <Text style={styles.pendingTitle}>Pendientes</Text>
          </View>
          <View style={styles.pendingBody}>
            <View style={styles.pendingItem}>
              <Text style={styles.pendingLabel}>Viajes en progreso</Text>
              <Text style={styles.pendingValue}>{stats?.pending_trips || 0}</Text>
            </View>
            <View style={styles.pendingItem}>
              <Text style={styles.pendingLabel}>Ganancias pendientes</Text>
              <Text style={styles.pendingValueMoney}>${(stats?.pending_earnings || 0).toFixed(2)}</Text>
            </View>
          </View>
        </View>
      )}

      {/* Monthly Breakdown */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Historial Mensual</Text>
        {stats?.monthly_breakdown && stats.monthly_breakdown.length > 0 ? (
          stats.monthly_breakdown.map((month, index) => (
            <View key={index} style={styles.monthRow}>
              <View style={styles.monthInfo}>
                <Text style={styles.monthName}>
                  {MONTH_NAMES[month.month - 1]} {month.year}
                </Text>
                <Text style={styles.monthTrips}>{month.trips} viajes</Text>
              </View>
              <Text style={styles.monthEarnings}>${month.earnings.toFixed(2)}</Text>
            </View>
          ))
        ) : (
          <View style={styles.emptyState}>
            <Ionicons name="calendar-outline" size={48} color="#666" />
            <Text style={styles.emptyText}>No hay historial de ganancias</Text>
          </View>
        )}
      </View>

      <View style={{ height: 40 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000',
    padding: 16,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#000',
  },
  totalCard: {
    backgroundColor: '#1a1a1a',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    marginBottom: 16,
    borderWidth: 2,
    borderColor: '#c9a227',
  },
  totalLabel: {
    color: '#888',
    fontSize: 14,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  totalValue: {
    color: '#c9a227',
    fontSize: 48,
    fontWeight: 'bold',
    marginVertical: 8,
  },
  totalDetails: {
    flexDirection: 'row',
    gap: 24,
    marginTop: 8,
  },
  detailItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  detailText: {
    color: '#aaa',
    fontSize: 14,
  },
  pendingCard: {
    backgroundColor: 'rgba(243, 156, 18, 0.1)',
    borderRadius: 12,
    padding: 16,
    marginBottom: 24,
    borderWidth: 1,
    borderColor: '#f39c12',
  },
  pendingHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  pendingTitle: {
    color: '#f39c12',
    fontSize: 16,
    fontWeight: '600',
  },
  pendingBody: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  pendingItem: {
    alignItems: 'center',
  },
  pendingLabel: {
    color: '#888',
    fontSize: 12,
  },
  pendingValue: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '600',
    marginTop: 4,
  },
  pendingValueMoney: {
    color: '#f39c12',
    fontSize: 18,
    fontWeight: '600',
    marginTop: 4,
  },
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    color: '#c9a227',
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 12,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  monthRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#1a1a1a',
    borderRadius: 12,
    padding: 16,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#333',
  },
  monthInfo: {
    flex: 1,
  },
  monthName: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '500',
  },
  monthTrips: {
    color: '#888',
    fontSize: 13,
    marginTop: 2,
  },
  monthEarnings: {
    color: '#c9a227',
    fontSize: 18,
    fontWeight: 'bold',
  },
  emptyState: {
    alignItems: 'center',
    padding: 40,
  },
  emptyText: {
    color: '#666',
    fontSize: 14,
    marginTop: 12,
  },
});
