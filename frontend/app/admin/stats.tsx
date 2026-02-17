import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../context/AuthContext';

const API_URL = process.env.EXPO_PUBLIC_BACKEND_URL;

interface OverviewStats {
  status_breakdown: Record<string, { count: number; earnings: number }>;
  total_drivers: number;
  completed_stats: { total: number; count: number; total_miles: number };
  today_trips: number;
  week_trips: number;
}

const STATUS_LABELS: Record<string, string> = {
  pending: 'Pendientes',
  assigned: 'Asignados',
  accepted: 'Aceptados',
  in_progress: 'En Progreso',
  completed: 'Completados',
  cancelled: 'Cancelados',
};

const STATUS_COLORS: Record<string, string> = {
  pending: '#f39c12',
  assigned: '#3498db',
  accepted: '#9b59b6',
  in_progress: '#e67e22',
  completed: '#27ae60',
  cancelled: '#e74c3c',
};

export default function StatsScreen() {
  const [stats, setStats] = useState<OverviewStats | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const { token } = useAuth();

  const fetchStats = async () => {
    try {
      const response = await fetch(`${API_URL}/api/stats/overview`, {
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
    if (token) {
      fetchStats();
    }
  }, [token]);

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
      {/* Overview Cards */}
      <View style={styles.overviewGrid}>
        <View style={styles.overviewCard}>
          <Ionicons name="car" size={28} color="#c9a227" />
          <Text style={styles.overviewValue}>{stats?.completed_stats?.count || 0}</Text>
          <Text style={styles.overviewLabel}>Viajes Completados</Text>
        </View>
        
        <View style={styles.overviewCard}>
          <Ionicons name="cash" size={28} color="#27ae60" />
          <Text style={styles.overviewValue}>${(stats?.completed_stats?.total || 0).toFixed(2)}</Text>
          <Text style={styles.overviewLabel}>Ganancias Totales</Text>
        </View>
        
        <View style={styles.overviewCard}>
          <Ionicons name="people" size={28} color="#3498db" />
          <Text style={styles.overviewValue}>{stats?.total_drivers || 0}</Text>
          <Text style={styles.overviewLabel}>Choferes</Text>
        </View>
        
        <View style={styles.overviewCard}>
          <Ionicons name="speedometer" size={28} color="#9b59b6" />
          <Text style={styles.overviewValue}>{(stats?.completed_stats?.total_miles || 0).toFixed(1)}</Text>
          <Text style={styles.overviewLabel}>Millas Totales</Text>
        </View>
      </View>

      {/* Quick Stats */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Actividad</Text>
        <View style={styles.quickStatsRow}>
          <View style={styles.quickStatCard}>
            <Text style={styles.quickStatValue}>{stats?.today_trips || 0}</Text>
            <Text style={styles.quickStatLabel}>Viajes Hoy</Text>
          </View>
          <View style={styles.quickStatCard}>
            <Text style={styles.quickStatValue}>{stats?.week_trips || 0}</Text>
            <Text style={styles.quickStatLabel}>Esta Semana</Text>
          </View>
        </View>
      </View>

      {/* Status Breakdown */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Por Estado</Text>
        {stats?.status_breakdown && Object.entries(stats.status_breakdown).map(([status, data]) => (
          <View key={status} style={styles.statusRow}>
            <View style={styles.statusInfo}>
              <View style={[styles.statusDot, { backgroundColor: STATUS_COLORS[status] || '#666' }]} />
              <Text style={styles.statusLabel}>{STATUS_LABELS[status] || status}</Text>
            </View>
            <View style={styles.statusValues}>
              <Text style={styles.statusCount}>{data.count}</Text>
              <Text style={styles.statusEarnings}>${data.earnings.toFixed(2)}</Text>
            </View>
          </View>
        ))}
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
  overviewGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 24,
  },
  overviewCard: {
    backgroundColor: '#1a1a1a',
    borderRadius: 12,
    padding: 16,
    width: '47%',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#333',
  },
  overviewValue: {
    color: '#fff',
    fontSize: 24,
    fontWeight: 'bold',
    marginTop: 8,
  },
  overviewLabel: {
    color: '#888',
    fontSize: 12,
    marginTop: 4,
    textAlign: 'center',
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
  quickStatsRow: {
    flexDirection: 'row',
    gap: 12,
  },
  quickStatCard: {
    flex: 1,
    backgroundColor: '#1a1a1a',
    borderRadius: 12,
    padding: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#333',
  },
  quickStatValue: {
    color: '#c9a227',
    fontSize: 32,
    fontWeight: 'bold',
  },
  quickStatLabel: {
    color: '#888',
    fontSize: 14,
    marginTop: 4,
  },
  statusRow: {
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
  statusInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  statusDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  statusLabel: {
    color: '#fff',
    fontSize: 15,
  },
  statusValues: {
    alignItems: 'flex-end',
  },
  statusCount: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  statusEarnings: {
    color: '#c9a227',
    fontSize: 14,
    marginTop: 2,
  },
});
