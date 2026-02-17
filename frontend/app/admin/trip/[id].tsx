import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert, ActivityIndicator, Linking, Platform, Modal, TextInput, KeyboardAvoidingView } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../../context/AuthContext';
import { WebView } from 'react-native-webview';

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
  tolls: { description: string; amount: number; added_by: string; added_by_name?: string; added_at: string }[];
  total_tolls: number;
}

const STATUS_COLORS: Record<string, string> = { pending: '#f39c12', assigned: '#3498db', accepted: '#9b59b6', in_progress: '#e67e22', completed: '#27ae60', cancelled: '#e74c3c' };
const STATUS_LABELS: Record<string, string> = { pending: 'Pendiente', assigned: 'Asignado', accepted: 'Aceptado', in_progress: 'En Progreso', completed: 'Completado', cancelled: 'Cancelado' };

export default function TripDetailScreen() {
  const { id } = useLocalSearchParams();
  const [trip, setTrip] = useState<Trip | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [showMapModal, setShowMapModal] = useState(false);
  const [showAddTollModal, setShowAddTollModal] = useState(false);
  const [newTollDescription, setNewTollDescription] = useState('');
  const [newTollAmount, setNewTollAmount] = useState('');
  const [isAddingToll, setIsAddingToll] = useState(false);
  const { token } = useAuth();
  const router = useRouter();

  useEffect(() => { fetchTrip(); }, [id]);

  const fetchTrip = async () => {
    try {
      const response = await fetch(`${API_URL}/api/trips/${id}`, { headers: { Authorization: `Bearer ${token}` } });
      if (response.ok) setTrip(await response.json());
    } catch (error) { console.error('Error:', error); }
    finally { setIsLoading(false); }
  };

  const formatDateTime = (dateString: string) => new Date(dateString).toLocaleDateString('es-ES', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });

  const openInWaze = async (address: string) => {
    const url = `https://waze.com/ul?q=${encodeURIComponent(address)}&navigate=yes`;
    try { await Linking.openURL(url); } catch { await Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`); }
  };

  const openGPSInMaps = async (lat: number, lng: number) => {
    const url = Platform.select({ ios: `maps:?ll=${lat},${lng}`, android: `geo:${lat},${lng}`, default: `https://www.google.com/maps/search/?api=1&query=${lat},${lng}` });
    await Linking.openURL(url as string);
  };

  const addToll = async () => {
    if (!newTollDescription.trim() || !newTollAmount.trim()) { Alert.alert('Error', 'Completa todos los campos'); return; }
    setIsAddingToll(true);
    try {
      const response = await fetch(`${API_URL}/api/trips/${id}/tolls`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ description: newTollDescription.trim(), amount: parseFloat(newTollAmount) }),
      });
      if (response.ok) {
        setTrip(await response.json());
        setShowAddTollModal(false);
        setNewTollDescription('');
        setNewTollAmount('');
        Alert.alert('Éxito', 'Peaje agregado');
      }
    } catch (error) { Alert.alert('Error', 'Error de conexión'); }
    finally { setIsAddingToll(false); }
  };

  const removeToll = async (index: number) => {
    Alert.alert('Eliminar Peaje', '¿Estás seguro?', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Eliminar', style: 'destructive', onPress: async () => {
        try {
          const response = await fetch(`${API_URL}/api/trips/${id}/tolls/${index}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
          if (response.ok) setTrip(await response.json());
        } catch (error) { Alert.alert('Error', 'No se pudo eliminar'); }
      }},
    ]);
  };

  const cancelTrip = async () => {
    Alert.alert('Cancelar Viaje', '¿Estás seguro?', [
      { text: 'No', style: 'cancel' },
      { text: 'Sí', style: 'destructive', onPress: async () => {
        try {
          const response = await fetch(`${API_URL}/api/trips/${id}/status`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
            body: JSON.stringify({ status: 'cancelled' }),
          });
          if (response.ok) fetchTrip();
        } catch (error) { Alert.alert('Error', 'No se pudo cancelar'); }
      }},
    ]);
  };

  if (isLoading) return <View style={styles.loadingContainer}><ActivityIndicator size="large" color="#c9a227" /></View>;
  if (!trip) return <View style={styles.loadingContainer}><Text style={styles.errorText}>Viaje no encontrado</Text></View>;

  const mapHtml = `<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width, initial-scale=1.0"><style>body{margin:0;padding:0;}iframe{width:100%;height:100%;border:0;}</style></head><body><iframe src="https://maps.google.com/maps?q=${encodeURIComponent(trip.pickup_address)}&t=&z=12&ie=UTF8&iwloc=&output=embed" allowfullscreen></iframe></body></html>`;

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}><Ionicons name="arrow-back" size={24} color="#c9a227" /></TouchableOpacity>
        <Text style={styles.headerTitle}>Detalle del Viaje</Text>
        <TouchableOpacity onPress={() => router.push(`/admin/trip/edit/${trip.id}`)}><Ionicons name="create-outline" size={24} color="#c9a227" /></TouchableOpacity>
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.statusSection}>
          <View style={[styles.statusBadge, { backgroundColor: STATUS_COLORS[trip.status] || '#888' }]}><Text style={styles.statusText}>{STATUS_LABELS[trip.status] || trip.status}</Text></View>
          <Text style={styles.earningsText}>${trip.driver_earnings.toFixed(2)}</Text>
        </View>

        <TouchableOpacity style={styles.mapPreviewButton} onPress={() => setShowMapModal(true)}>
          <Ionicons name="map-outline" size={24} color="#c9a227" />
          <Text style={styles.mapPreviewText}>Ver Mapa de la Ruta</Text>
          <Ionicons name="chevron-forward" size={20} color="#666" />
        </TouchableOpacity>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Ruta</Text>
          <TouchableOpacity style={styles.addressCard} onPress={() => openInWaze(trip.pickup_address)}>
            <View style={styles.addressIcon}><Ionicons name="location" size={24} color="#27ae60" /></View>
            <View style={styles.addressContent}><Text style={styles.addressLabel}>Recogida</Text><Text style={styles.addressText}>{trip.pickup_address}</Text></View>
            <Ionicons name="navigate" size={20} color="#c9a227" />
          </TouchableOpacity>

          {trip.stops.map((stop, index) => (
            <TouchableOpacity key={index} style={styles.addressCard} onPress={() => openInWaze(stop.address)}>
              <View style={styles.addressIcon}><Ionicons name="ellipse" size={16} color="#f39c12" /></View>
              <View style={styles.addressContent}><Text style={styles.addressLabel}>Parada {stop.order}</Text><Text style={styles.addressText}>{stop.address}</Text></View>
              <Ionicons name="navigate" size={20} color="#c9a227" />
            </TouchableOpacity>
          ))}

          <TouchableOpacity style={styles.addressCard} onPress={() => openInWaze(trip.dropoff_address)}>
            <View style={styles.addressIcon}><Ionicons name="flag" size={24} color="#e74c3c" /></View>
            <View style={styles.addressContent}><Text style={styles.addressLabel}>Dejada</Text><Text style={styles.addressText}>{trip.dropoff_address}</Text></View>
            <Ionicons name="navigate" size={20} color="#c9a227" />
          </TouchableOpacity>
        </View>

        {/* Tolls Section */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Peajes</Text>
            <TouchableOpacity onPress={() => setShowAddTollModal(true)}><Ionicons name="add-circle" size={24} color="#c9a227" /></TouchableOpacity>
          </View>

          {trip.tolls && trip.tolls.length > 0 ? (
            <>
              {trip.tolls.map((toll, index) => (
                <View key={index} style={styles.tollCard}>
                  <View style={styles.tollInfo}><Text style={styles.tollDescription}>{toll.description}</Text><Text style={styles.tollAddedBy}>Por: {toll.added_by_name || toll.added_by}</Text></View>
                  <Text style={styles.tollAmount}>${toll.amount.toFixed(2)}</Text>
                  <TouchableOpacity onPress={() => removeToll(index)}><Ionicons name="trash-outline" size={18} color="#e74c3c" /></TouchableOpacity>
                </View>
              ))}
              <View style={styles.tollTotal}><Text style={styles.tollTotalLabel}>Total Peajes:</Text><Text style={styles.tollTotalAmount}>${(trip.total_tolls || 0).toFixed(2)}</Text></View>
            </>
          ) : <Text style={styles.noTolls}>No hay peajes registrados</Text>}

          <TouchableOpacity style={styles.addButton} onPress={() => setShowAddTollModal(true)}>
            <Ionicons name="cash-outline" size={22} color="#c9a227" /><Text style={styles.addButtonText}>Agregar Peaje</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Información</Text>
          <View style={styles.infoItem}><Ionicons name="time" size={22} color="#c9a227" /><Text style={styles.infoLabel}>Hora</Text><Text style={styles.infoValue}>{formatDateTime(trip.pickup_time)}</Text></View>
          <View style={styles.infoItem}><Ionicons name="person" size={22} color="#c9a227" /><Text style={styles.infoLabel}>Chofer</Text><Text style={styles.infoValue}>{trip.driver_name || 'Sin asignar'}</Text></View>
          {trip.distance_miles && <View style={styles.infoItem}><Ionicons name="speedometer" size={22} color="#c9a227" /><Text style={styles.infoLabel}>Distancia</Text><Text style={styles.infoValue}>{trip.distance_miles} mi</Text></View>}
          {trip.estimated_time_minutes && <View style={styles.infoItem}><Ionicons name="hourglass" size={22} color="#c9a227" /><Text style={styles.infoLabel}>Tiempo</Text><Text style={styles.infoValue}>{trip.estimated_time_minutes} min</Text></View>}
          {trip.notes && <View style={styles.notesCard}><Text style={styles.notesLabel}>Notas</Text><Text style={styles.notesText}>{trip.notes}</Text></View>}
        </View>

        {(trip.gps_start || trip.gps_end) && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Prueba GPS</Text>
            {trip.gps_start && (
              <TouchableOpacity style={styles.gpsCard} onPress={() => openGPSInMaps(trip.gps_start!.latitude, trip.gps_start!.longitude)}>
                <Ionicons name="play-circle" size={28} color="#27ae60" />
                <View style={styles.gpsContent}><Text style={styles.gpsLabel}>Inicio</Text><Text style={styles.gpsCoords}>{trip.gps_start.latitude.toFixed(6)}, {trip.gps_start.longitude.toFixed(6)}</Text><Text style={styles.gpsTime}>{new Date(trip.gps_start.timestamp).toLocaleString('es-ES')}</Text></View>
                <Ionicons name="map" size={20} color="#c9a227" />
              </TouchableOpacity>
            )}
            {trip.gps_end && (
              <TouchableOpacity style={styles.gpsCard} onPress={() => openGPSInMaps(trip.gps_end!.latitude, trip.gps_end!.longitude)}>
                <Ionicons name="stop-circle" size={28} color="#e74c3c" />
                <View style={styles.gpsContent}><Text style={styles.gpsLabel}>Fin</Text><Text style={styles.gpsCoords}>{trip.gps_end.latitude.toFixed(6)}, {trip.gps_end.longitude.toFixed(6)}</Text><Text style={styles.gpsTime}>{new Date(trip.gps_end.timestamp).toLocaleString('es-ES')}</Text></View>
                <Ionicons name="map" size={20} color="#c9a227" />
              </TouchableOpacity>
            )}
          </View>
        )}

        {trip.status !== 'completed' && trip.status !== 'cancelled' && (
          <TouchableOpacity style={styles.cancelButton} onPress={cancelTrip}>
            <Ionicons name="close-circle" size={22} color="#e74c3c" /><Text style={styles.cancelButtonText}>Cancelar Viaje</Text>
          </TouchableOpacity>
        )}
        <View style={{ height: 40 }} />
      </ScrollView>

      {/* Add Toll Modal */}
      <Modal visible={showAddTollModal} animationType="slide" transparent onRequestClose={() => setShowAddTollModal(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}><Text style={styles.modalTitle}>Agregar Peaje</Text><TouchableOpacity onPress={() => setShowAddTollModal(false)}><Ionicons name="close" size={24} color="#fff" /></TouchableOpacity></View>
            <TextInput style={styles.modalInput} placeholder="Descripción (ej: Peaje I-95)" placeholderTextColor="#666" value={newTollDescription} onChangeText={setNewTollDescription} />
            <TextInput style={styles.modalInput} placeholder="Monto ($)" placeholderTextColor="#666" value={newTollAmount} onChangeText={setNewTollAmount} keyboardType="decimal-pad" />
            <TouchableOpacity style={[styles.modalButton, isAddingToll && styles.modalButtonDisabled]} onPress={addToll} disabled={isAddingToll}>
              {isAddingToll ? <ActivityIndicator color="#000" /> : <Text style={styles.modalButtonText}>Agregar Peaje</Text>}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Map Modal */}
      <Modal visible={showMapModal} animationType="slide" onRequestClose={() => setShowMapModal(false)}>
        <View style={styles.mapModalContainer}>
          <View style={styles.mapModalHeader}><Text style={styles.mapModalTitle}>Mapa de la Ruta</Text><TouchableOpacity onPress={() => setShowMapModal(false)}><Ionicons name="close" size={28} color="#fff" /></TouchableOpacity></View>
          <WebView source={{ html: mapHtml }} style={styles.mapWebView} />
          <View style={styles.mapLegend}>
            <View style={styles.legendItem}><Ionicons name="location" size={18} color="#27ae60" /><Text style={styles.legendText} numberOfLines={1}>Recogida: {trip.pickup_address}</Text></View>
            {trip.stops.map((s, i) => <View key={i} style={styles.legendItem}><Ionicons name="ellipse" size={14} color="#f39c12" /><Text style={styles.legendText} numberOfLines={1}>Parada {s.order}: {s.address}</Text></View>)}
            <View style={styles.legendItem}><Ionicons name="flag" size={18} color="#e74c3c" /><Text style={styles.legendText} numberOfLines={1}>Destino: {trip.dropoff_address}</Text></View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#000' },
  errorText: { color: '#e74c3c', fontSize: 16 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 60, paddingBottom: 16, backgroundColor: '#1a1a1a' },
  headerTitle: { color: '#c9a227', fontSize: 18, fontWeight: 'bold' },
  content: { flex: 1, padding: 16 },
  statusSection: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  statusBadge: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20 },
  statusText: { color: '#fff', fontSize: 14, fontWeight: '600' },
  earningsText: { color: '#c9a227', fontSize: 28, fontWeight: 'bold' },
  mapPreviewButton: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#1a1a1a', borderRadius: 12, padding: 16, marginBottom: 16, borderWidth: 1, borderColor: '#c9a227' },
  mapPreviewText: { flex: 1, color: '#c9a227', fontSize: 16, fontWeight: '600', marginLeft: 12 },
  section: { marginBottom: 24 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  sectionTitle: { color: '#c9a227', fontSize: 14, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 12 },
  addressCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#1a1a1a', borderRadius: 12, padding: 16, marginBottom: 8, borderWidth: 1, borderColor: '#333' },
  addressIcon: { width: 40, height: 40, justifyContent: 'center', alignItems: 'center' },
  addressContent: { flex: 1, marginLeft: 8 },
  addressLabel: { color: '#888', fontSize: 12, marginBottom: 4 },
  addressText: { color: '#fff', fontSize: 15 },
  infoItem: { backgroundColor: '#1a1a1a', borderRadius: 12, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 8, borderWidth: 1, borderColor: '#333' },
  infoLabel: { color: '#888', fontSize: 13, flex: 1 },
  infoValue: { color: '#fff', fontSize: 14, fontWeight: '500' },
  notesCard: { backgroundColor: '#1a1a1a', borderRadius: 12, padding: 16, marginTop: 8, borderWidth: 1, borderColor: '#333' },
  notesLabel: { color: '#888', fontSize: 12, marginBottom: 8 },
  notesText: { color: '#fff', fontSize: 14, lineHeight: 20 },
  gpsCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#1a1a1a', borderRadius: 12, padding: 16, marginBottom: 8, borderWidth: 1, borderColor: '#333', gap: 12 },
  gpsContent: { flex: 1 },
  gpsLabel: { color: '#fff', fontSize: 14, fontWeight: '500' },
  gpsCoords: { color: '#888', fontSize: 12, marginTop: 4, fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace' },
  gpsTime: { color: '#666', fontSize: 11, marginTop: 4 },
  tollCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#1a1a1a', borderRadius: 12, padding: 16, marginBottom: 8, borderWidth: 1, borderColor: '#333' },
  tollInfo: { flex: 1 },
  tollDescription: { color: '#fff', fontSize: 15 },
  tollAddedBy: { color: '#666', fontSize: 12, marginTop: 4 },
  tollAmount: { color: '#c9a227', fontSize: 18, fontWeight: 'bold', marginRight: 12 },
  tollTotal: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: 'rgba(201,162,39,0.1)', borderRadius: 12, padding: 16, marginTop: 8, borderWidth: 1, borderColor: '#c9a227' },
  tollTotalLabel: { color: '#c9a227', fontSize: 16, fontWeight: '600' },
  tollTotalAmount: { color: '#c9a227', fontSize: 20, fontWeight: 'bold' },
  noTolls: { color: '#666', fontSize: 14, textAlign: 'center', padding: 20 },
  addButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(201,162,39,0.1)', borderRadius: 12, padding: 16, marginTop: 8, borderWidth: 1, borderColor: '#c9a227', borderStyle: 'dashed', gap: 8 },
  addButtonText: { color: '#c9a227', fontSize: 15, fontWeight: '600' },
  cancelButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(231,76,60,0.1)', borderRadius: 12, padding: 16, gap: 8, marginTop: 16, borderWidth: 1, borderColor: '#e74c3c' },
  cancelButtonText: { color: '#e74c3c', fontSize: 16, fontWeight: '600' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.8)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: '#1a1a1a', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 },
  modalTitle: { color: '#c9a227', fontSize: 20, fontWeight: 'bold' },
  modalInput: { backgroundColor: '#000', borderRadius: 12, padding: 16, color: '#fff', fontSize: 16, borderWidth: 1, borderColor: '#333', marginBottom: 16 },
  modalButton: { backgroundColor: '#c9a227', borderRadius: 12, padding: 16, alignItems: 'center' },
  modalButtonDisabled: { opacity: 0.7 },
  modalButtonText: { color: '#000', fontSize: 16, fontWeight: '600' },
  mapModalContainer: { flex: 1, backgroundColor: '#000' },
  mapModalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingTop: 60, paddingBottom: 16, backgroundColor: '#1a1a1a' },
  mapModalTitle: { color: '#c9a227', fontSize: 18, fontWeight: 'bold' },
  mapWebView: { flex: 1 },
  mapLegend: { backgroundColor: '#1a1a1a', padding: 16 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  legendText: { color: '#fff', fontSize: 13, flex: 1 },
});
