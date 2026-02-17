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
  Modal,
  TextInput,
  KeyboardAvoidingView,
  ActionSheetIOS,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../../context/AuthContext';
import * as Location from 'expo-location';
import { WebView } from 'react-native-webview';

const API_URL = process.env.EXPO_PUBLIC_BACKEND_URL;

interface Stop {
  address: string;
  order: number;
  added_by_driver?: boolean;
}

interface Toll {
  description: string;
  amount: number;
  added_by: string;
  added_by_name?: string;
  added_at: string;
}

interface Trip {
  id: string;
  pickup_address: string;
  dropoff_address: string;
  stops: Stop[];
  pickup_time: string;
  driver_earnings: number;
  distance_miles: number | null;
  estimated_time_minutes: number | null;
  status: string;
  gps_start: { latitude: number; longitude: number; timestamp: string } | null;
  gps_end: { latitude: number; longitude: number; timestamp: string } | null;
  notes: string | null;
  tolls: Toll[];
  total_tolls: number;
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

export default function DriverTripDetailScreen() {
  const { id } = useLocalSearchParams();
  const [trip, setTrip] = useState<Trip | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isUpdating, setIsUpdating] = useState(false);
  const [showAddStopModal, setShowAddStopModal] = useState(false);
  const [showAddTollModal, setShowAddTollModal] = useState(false);
  const [showMapModal, setShowMapModal] = useState(false);
  const [newStopAddress, setNewStopAddress] = useState('');
  const [newTollDescription, setNewTollDescription] = useState('');
  const [newTollAmount, setNewTollAmount] = useState('');
  const [isAddingStop, setIsAddingStop] = useState(false);
  const [isAddingToll, setIsAddingToll] = useState(false);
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

  const openNavigation = async (address: string) => {
    const encodedAddress = encodeURIComponent(address);
    
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          options: ['Cancelar', 'Apple Maps', 'Google Maps', 'Waze'],
          cancelButtonIndex: 0,
          title: 'Selecciona tu app de navegación',
        },
        async (buttonIndex) => {
          let url = '';
          switch (buttonIndex) {
            case 1:
              url = `http://maps.apple.com/?daddr=${encodedAddress}&dirflg=d`;
              break;
            case 2:
              url = `comgooglemaps://?daddr=${encodedAddress}&directionsmode=driving`;
              const canOpenGoogle = await Linking.canOpenURL(url);
              if (!canOpenGoogle) {
                url = `https://www.google.com/maps/dir/?api=1&destination=${encodedAddress}&travelmode=driving`;
              }
              break;
            case 3:
              url = `https://waze.com/ul?q=${encodedAddress}&navigate=yes`;
              break;
            default:
              return;
          }
          if (url) await Linking.openURL(url);
        }
      );
    } else {
      Alert.alert(
        'Selecciona tu app de navegación',
        'Elige cómo quieres navegar',
        [
          { text: 'Cancelar', style: 'cancel' },
          {
            text: 'Google Maps',
            onPress: async () => {
              await Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${encodedAddress}&travelmode=driving`);
            },
          },
          {
            text: 'Waze',
            onPress: async () => {
              await Linking.openURL(`https://waze.com/ul?q=${encodedAddress}&navigate=yes`);
            },
          },
          {
            text: 'Otro Mapa',
            onPress: async () => {
              const url = `geo:0,0?q=${encodedAddress}`;
              const canOpen = await Linking.canOpenURL(url);
              if (canOpen) {
                await Linking.openURL(url);
              } else {
                await Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${encodedAddress}`);
              }
            },
          },
        ]
      );
    }
  };

  const getMapUrl = () => {
    if (!trip) return '';
    const origin = encodeURIComponent(trip.pickup_address);
    const destination = encodeURIComponent(trip.dropoff_address);
    const waypoints = trip.stops.map(s => encodeURIComponent(s.address)).join('|');
    
    let url = `https://www.google.com/maps/embed/v1/directions?key=AIzaSyBFw0Qbyq9zTFTd-tUY6CE&origin=${origin}&destination=${destination}&mode=driving`;
    if (waypoints) {
      url += `&waypoints=${waypoints}`;
    }
    
    // Fallback to OpenStreetMap embed
    const fallbackUrl = `https://www.openstreetmap.org/export/embed.html?bbox=-80.5,25.5,-80.0,26.0&layer=mapnik&marker=25.7617,-80.1918`;
    
    return `https://maps.google.com/maps?q=${origin}&t=&z=13&ie=UTF8&iwloc=&output=embed`;
  };

  const getCurrentLocation = async (): Promise<{ latitude: number; longitude: number } | null> => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permiso Denegado', 'Se necesita acceso a la ubicación');
        return null;
      }
      const location = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      return { latitude: location.coords.latitude, longitude: location.coords.longitude };
    } catch (error) {
      Alert.alert('Error', 'No se pudo obtener la ubicación');
      return null;
    }
  };

  const addStop = async () => {
    if (!newStopAddress.trim()) {
      Alert.alert('Error', 'Por favor ingresa una dirección');
      return;
    }
    setIsAddingStop(true);
    try {
      const response = await fetch(`${API_URL}/api/trips/${id}/add-stop`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ address: newStopAddress.trim() }),
      });
      if (response.ok) {
        const updatedTrip = await response.json();
        setTrip(updatedTrip);
        setShowAddStopModal(false);
        setNewStopAddress('');
        Alert.alert('Éxito', 'Parada agregada');
      }
    } catch (error) {
      Alert.alert('Error', 'Error de conexión');
    } finally {
      setIsAddingStop(false);
    }
  };

  const addToll = async () => {
    if (!newTollDescription.trim() || !newTollAmount.trim()) {
      Alert.alert('Error', 'Por favor completa todos los campos');
      return;
    }
    setIsAddingToll(true);
    try {
      const response = await fetch(`${API_URL}/api/trips/${id}/tolls`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ 
          description: newTollDescription.trim(), 
          amount: parseFloat(newTollAmount) 
        }),
      });
      if (response.ok) {
        const updatedTrip = await response.json();
        setTrip(updatedTrip);
        setShowAddTollModal(false);
        setNewTollDescription('');
        setNewTollAmount('');
        Alert.alert('Éxito', 'Peaje agregado');
      }
    } catch (error) {
      Alert.alert('Error', 'Error de conexión');
    } finally {
      setIsAddingToll(false);
    }
  };

  const removeToll = async (index: number) => {
    Alert.alert('Eliminar Peaje', '¿Estás seguro?', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Eliminar',
        style: 'destructive',
        onPress: async () => {
          try {
            const response = await fetch(`${API_URL}/api/trips/${id}/tolls/${index}`, {
              method: 'DELETE',
              headers: { Authorization: `Bearer ${token}` },
            });
            if (response.ok) {
              const updatedTrip = await response.json();
              setTrip(updatedTrip);
            }
          } catch (error) {
            Alert.alert('Error', 'No se pudo eliminar');
          }
        },
      },
    ]);
  };

  const removeStop = async (stopOrder: number) => {
    Alert.alert('Eliminar Parada', '¿Estás seguro?', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Eliminar',
        style: 'destructive',
        onPress: async () => {
          try {
            const response = await fetch(`${API_URL}/api/trips/${id}/stops/${stopOrder}`, {
              method: 'DELETE',
              headers: { Authorization: `Bearer ${token}` },
            });
            if (response.ok) {
              const updatedTrip = await response.json();
              setTrip(updatedTrip);
            }
          } catch (error) {
            Alert.alert('Error', 'No se pudo eliminar');
          }
        },
      },
    ]);
  };

  const acceptTrip = async () => {
    setIsUpdating(true);
    try {
      const response = await fetch(`${API_URL}/api/trips/${id}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ status: 'accepted' }),
      });
      if (response.ok) {
        fetchTrip();
        Alert.alert('Éxito', 'Viaje aceptado');
      }
    } catch (error) {
      Alert.alert('Error', 'No se pudo aceptar');
    } finally {
      setIsUpdating(false);
    }
  };

  const startTrip = async () => {
    Alert.alert('Iniciar Viaje', 'Se registrará tu GPS. ¿Continuar?', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Iniciar',
        onPress: async () => {
          setIsUpdating(true);
          try {
            const location = await getCurrentLocation();
            if (!location) { setIsUpdating(false); return; }
            const response = await fetch(`${API_URL}/api/trips/${id}/gps-start`, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
              body: JSON.stringify(location),
            });
            if (response.ok) {
              fetchTrip();
              Alert.alert('Éxito', 'Viaje iniciado');
            }
          } catch (error) {
            Alert.alert('Error', 'No se pudo iniciar');
          } finally {
            setIsUpdating(false);
          }
        },
      },
    ]);
  };

  const completeTrip = async () => {
    Alert.alert('Completar Viaje', 'Se registrará tu GPS. ¿Continuar?', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Completar',
        onPress: async () => {
          setIsUpdating(true);
          try {
            const location = await getCurrentLocation();
            if (!location) { setIsUpdating(false); return; }
            const response = await fetch(`${API_URL}/api/trips/${id}/gps-end`, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
              body: JSON.stringify(location),
            });
            if (response.ok) {
              fetchTrip();
              Alert.alert('Éxito', '¡Viaje completado!');
            }
          } catch (error) {
            Alert.alert('Error', 'No se pudo completar');
          } finally {
            setIsUpdating(false);
          }
        },
      },
    ]);
  };

  if (isLoading) {
    return <View style={styles.loadingContainer}><ActivityIndicator size="large" color="#c9a227" /></View>;
  }

  if (!trip) {
    return <View style={styles.loadingContainer}><Text style={styles.errorText}>Viaje no encontrado</Text></View>;
  }

  const canModify = !['completed', 'cancelled'].includes(trip.status);
  const mapHtml = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <style>body{margin:0;padding:0;}iframe{width:100%;height:100%;border:0;}</style>
    </head>
    <body>
      <iframe src="https://maps.google.com/maps?q=${encodeURIComponent(trip.pickup_address)}&t=&z=12&ie=UTF8&iwloc=&output=embed" allowfullscreen></iframe>
    </body>
    </html>
  `;

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={24} color="#c9a227" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Detalle del Viaje</Text>
        <TouchableOpacity onPress={() => setShowMapModal(true)}>
          <Ionicons name="map" size={24} color="#c9a227" />
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.statusSection}>
          <View style={[styles.statusBadge, { backgroundColor: STATUS_COLORS[trip.status] || '#888' }]}>
            <Text style={styles.statusText}>{STATUS_LABELS[trip.status] || trip.status}</Text>
          </View>
          <Text style={styles.earningsText}>${trip.driver_earnings.toFixed(2)}</Text>
        </View>

        {/* Map Preview Button */}
        <TouchableOpacity style={styles.mapPreviewButton} onPress={() => setShowMapModal(true)}>
          <Ionicons name="map-outline" size={24} color="#c9a227" />
          <Text style={styles.mapPreviewText}>Ver Mapa de la Ruta</Text>
          <Ionicons name="chevron-forward" size={20} color="#666" />
        </TouchableOpacity>

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Ruta del Viaje</Text>
            {canModify && (
              <TouchableOpacity onPress={() => setShowAddStopModal(true)}>
                <Ionicons name="add-circle" size={24} color="#c9a227" />
              </TouchableOpacity>
            )}
          </View>

          <View style={styles.addressCard}>
            <View style={styles.addressIcon}><Ionicons name="location" size={24} color="#27ae60" /></View>
            <View style={styles.addressContent}>
              <Text style={styles.addressLabel}>Recogida</Text>
              <Text style={styles.addressText}>{trip.pickup_address}</Text>
            </View>
            <TouchableOpacity style={styles.navigateButton} onPress={() => openNavigation(trip.pickup_address)}>
              <Ionicons name="navigate" size={22} color="#fff" />
            </TouchableOpacity>
          </View>

          {trip.stops.map((stop, index) => (
            <View key={index} style={styles.addressCard}>
              <View style={styles.addressIcon}><Ionicons name="ellipse" size={16} color="#f39c12" /></View>
              <View style={styles.addressContent}>
                <View style={styles.stopHeader}>
                  <Text style={styles.addressLabel}>Parada {stop.order} {stop.added_by_driver && <Text style={styles.addedTag}>(Agregada)</Text>}</Text>
                  {canModify && <TouchableOpacity onPress={() => removeStop(stop.order)}><Ionicons name="trash-outline" size={18} color="#e74c3c" /></TouchableOpacity>}
                </View>
                <Text style={styles.addressText}>{stop.address}</Text>
              </View>
              <TouchableOpacity style={styles.navigateButton} onPress={() => openNavigation(stop.address)}>
                <Ionicons name="navigate" size={22} color="#fff" />
              </TouchableOpacity>
            </View>
          ))}

          {canModify && (
            <TouchableOpacity style={styles.addButton} onPress={() => setShowAddStopModal(true)}>
              <Ionicons name="add-circle-outline" size={22} color="#c9a227" />
              <Text style={styles.addButtonText}>Agregar Parada</Text>
            </TouchableOpacity>
          )}

          <View style={styles.addressCard}>
            <View style={styles.addressIcon}><Ionicons name="flag" size={24} color="#e74c3c" /></View>
            <View style={styles.addressContent}>
              <Text style={styles.addressLabel}>Destino Final</Text>
              <Text style={styles.addressText}>{trip.dropoff_address}</Text>
            </View>
            <TouchableOpacity style={styles.navigateButton} onPress={() => openNavigation(trip.dropoff_address)}>
              <Ionicons name="navigate" size={22} color="#fff" />
            </TouchableOpacity>
          </View>
        </View>

        {/* Tolls Section */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Peajes</Text>
            {canModify && (
              <TouchableOpacity onPress={() => setShowAddTollModal(true)}>
                <Ionicons name="add-circle" size={24} color="#c9a227" />
              </TouchableOpacity>
            )}
          </View>

          {trip.tolls && trip.tolls.length > 0 ? (
            <>
              {trip.tolls.map((toll, index) => (
                <View key={index} style={styles.tollCard}>
                  <View style={styles.tollInfo}>
                    <Text style={styles.tollDescription}>{toll.description}</Text>
                    <Text style={styles.tollAddedBy}>Agregado por: {toll.added_by_name || toll.added_by}</Text>
                  </View>
                  <Text style={styles.tollAmount}>${toll.amount.toFixed(2)}</Text>
                  {canModify && (
                    <TouchableOpacity onPress={() => removeToll(index)} style={styles.tollDelete}>
                      <Ionicons name="trash-outline" size={18} color="#e74c3c" />
                    </TouchableOpacity>
                  )}
                </View>
              ))}
              <View style={styles.tollTotal}>
                <Text style={styles.tollTotalLabel}>Total Peajes:</Text>
                <Text style={styles.tollTotalAmount}>${(trip.total_tolls || 0).toFixed(2)}</Text>
              </View>
            </>
          ) : (
            <Text style={styles.noTolls}>No hay peajes registrados</Text>
          )}

          {canModify && (
            <TouchableOpacity style={styles.addButton} onPress={() => setShowAddTollModal(true)}>
              <Ionicons name="cash-outline" size={22} color="#c9a227" />
              <Text style={styles.addButtonText}>Agregar Peaje</Text>
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Información</Text>
          <View style={styles.infoItem}>
            <Ionicons name="time" size={22} color="#c9a227" />
            <Text style={styles.infoLabel}>Hora de Recogida</Text>
            <Text style={styles.infoValue}>{formatDateTime(trip.pickup_time)}</Text>
          </View>
          {trip.distance_miles && (
            <View style={styles.infoItem}>
              <Ionicons name="speedometer" size={22} color="#c9a227" />
              <Text style={styles.infoLabel}>Distancia</Text>
              <Text style={styles.infoValue}>{trip.distance_miles} millas</Text>
            </View>
          )}
          {trip.notes && (
            <View style={styles.notesCard}>
              <Text style={styles.notesLabel}>Notas</Text>
              <Text style={styles.notesText}>{trip.notes}</Text>
            </View>
          )}
        </View>

        {trip.status === 'assigned' && (
          <TouchableOpacity style={[styles.actionButton, styles.acceptButton]} onPress={acceptTrip} disabled={isUpdating}>
            {isUpdating ? <ActivityIndicator color="#fff" /> : <><Ionicons name="checkmark-circle" size={24} color="#fff" /><Text style={styles.actionButtonText}>Aceptar Viaje</Text></>}
          </TouchableOpacity>
        )}
        {trip.status === 'accepted' && (
          <TouchableOpacity style={[styles.actionButton, styles.startButton]} onPress={startTrip} disabled={isUpdating}>
            {isUpdating ? <ActivityIndicator color="#fff" /> : <><Ionicons name="play-circle" size={24} color="#fff" /><Text style={styles.actionButtonText}>Iniciar Viaje</Text></>}
          </TouchableOpacity>
        )}
        {trip.status === 'in_progress' && (
          <TouchableOpacity style={[styles.actionButton, styles.completeButton]} onPress={completeTrip} disabled={isUpdating}>
            {isUpdating ? <ActivityIndicator color="#fff" /> : <><Ionicons name="flag" size={24} color="#fff" /><Text style={styles.actionButtonText}>Completar Viaje</Text></>}
          </TouchableOpacity>
        )}
        {trip.status === 'completed' && (
          <View style={styles.completedBanner}>
            <Ionicons name="checkmark-done-circle" size={32} color="#27ae60" />
            <Text style={styles.completedText}>¡Viaje Completado!</Text>
          </View>
        )}
        <View style={{ height: 40 }} />
      </ScrollView>

      {/* Add Stop Modal */}
      <Modal visible={showAddStopModal} animationType="slide" transparent onRequestClose={() => setShowAddStopModal(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Agregar Parada</Text>
              <TouchableOpacity onPress={() => setShowAddStopModal(false)}><Ionicons name="close" size={24} color="#fff" /></TouchableOpacity>
            </View>
            <TextInput style={styles.modalInput} placeholder="Dirección de la parada" placeholderTextColor="#666" value={newStopAddress} onChangeText={setNewStopAddress} multiline />
            <TouchableOpacity style={[styles.modalButton, isAddingStop && styles.modalButtonDisabled]} onPress={addStop} disabled={isAddingStop}>
              {isAddingStop ? <ActivityIndicator color="#000" /> : <Text style={styles.modalButtonText}>Agregar Parada</Text>}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Add Toll Modal */}
      <Modal visible={showAddTollModal} animationType="slide" transparent onRequestClose={() => setShowAddTollModal(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Agregar Peaje</Text>
              <TouchableOpacity onPress={() => setShowAddTollModal(false)}><Ionicons name="close" size={24} color="#fff" /></TouchableOpacity>
            </View>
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
          <View style={styles.mapModalHeader}>
            <Text style={styles.mapModalTitle}>Mapa de la Ruta</Text>
            <TouchableOpacity onPress={() => setShowMapModal(false)} style={styles.mapCloseButton}>
              <Ionicons name="close" size={28} color="#fff" />
            </TouchableOpacity>
          </View>
          <WebView source={{ html: mapHtml }} style={styles.mapWebView} />
          <View style={styles.mapLegend}>
            <View style={styles.legendItem}><Ionicons name="location" size={18} color="#27ae60" /><Text style={styles.legendText}>Recogida: {trip.pickup_address}</Text></View>
            {trip.stops.map((s, i) => <View key={i} style={styles.legendItem}><Ionicons name="ellipse" size={14} color="#f39c12" /><Text style={styles.legendText}>Parada {s.order}: {s.address}</Text></View>)}
            <View style={styles.legendItem}><Ionicons name="flag" size={18} color="#e74c3c" /><Text style={styles.legendText}>Destino: {trip.dropoff_address}</Text></View>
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
  earningsText: { color: '#c9a227', fontSize: 32, fontWeight: 'bold' },
  mapPreviewButton: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#1a1a1a', borderRadius: 12, padding: 16, marginBottom: 16, borderWidth: 1, borderColor: '#c9a227' },
  mapPreviewText: { flex: 1, color: '#c9a227', fontSize: 16, fontWeight: '600', marginLeft: 12 },
  section: { marginBottom: 24 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  sectionTitle: { color: '#c9a227', fontSize: 14, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 1 },
  addressCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#1a1a1a', borderRadius: 12, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: '#333' },
  addressIcon: { width: 40, height: 40, justifyContent: 'center', alignItems: 'center' },
  addressContent: { flex: 1, marginLeft: 8, marginRight: 12 },
  stopHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  addressLabel: { color: '#888', fontSize: 12, marginBottom: 4 },
  addedTag: { color: '#c9a227', fontStyle: 'italic' },
  addressText: { color: '#fff', fontSize: 15 },
  navigateButton: { width: 48, height: 48, borderRadius: 24, backgroundColor: '#c9a227', justifyContent: 'center', alignItems: 'center' },
  addButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(201,162,39,0.1)', borderRadius: 12, padding: 16, marginVertical: 8, borderWidth: 1, borderColor: '#c9a227', borderStyle: 'dashed', gap: 8 },
  addButtonText: { color: '#c9a227', fontSize: 15, fontWeight: '600' },
  tollCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#1a1a1a', borderRadius: 12, padding: 16, marginBottom: 8, borderWidth: 1, borderColor: '#333' },
  tollInfo: { flex: 1 },
  tollDescription: { color: '#fff', fontSize: 15 },
  tollAddedBy: { color: '#666', fontSize: 12, marginTop: 4 },
  tollAmount: { color: '#c9a227', fontSize: 18, fontWeight: 'bold', marginRight: 12 },
  tollDelete: { padding: 4 },
  tollTotal: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: 'rgba(201,162,39,0.1)', borderRadius: 12, padding: 16, marginTop: 8, borderWidth: 1, borderColor: '#c9a227' },
  tollTotalLabel: { color: '#c9a227', fontSize: 16, fontWeight: '600' },
  tollTotalAmount: { color: '#c9a227', fontSize: 20, fontWeight: 'bold' },
  noTolls: { color: '#666', fontSize: 14, textAlign: 'center', padding: 20 },
  infoItem: { backgroundColor: '#1a1a1a', borderRadius: 12, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 8, borderWidth: 1, borderColor: '#333' },
  infoLabel: { color: '#888', fontSize: 13, flex: 1 },
  infoValue: { color: '#fff', fontSize: 14, fontWeight: '500' },
  notesCard: { backgroundColor: '#1a1a1a', borderRadius: 12, padding: 16, marginTop: 8, borderWidth: 1, borderColor: '#333' },
  notesLabel: { color: '#888', fontSize: 12, marginBottom: 8 },
  notesText: { color: '#fff', fontSize: 14, lineHeight: 20 },
  actionButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', padding: 18, borderRadius: 12, gap: 10, marginTop: 16 },
  acceptButton: { backgroundColor: '#9b59b6' },
  startButton: { backgroundColor: '#e67e22' },
  completeButton: { backgroundColor: '#27ae60' },
  actionButtonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  completedBanner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(39,174,96,0.1)', padding: 20, borderRadius: 12, marginTop: 16, gap: 12, borderWidth: 1, borderColor: '#27ae60' },
  completedText: { color: '#27ae60', fontSize: 18, fontWeight: '600' },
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
  mapCloseButton: { padding: 4 },
  mapWebView: { flex: 1 },
  mapLegend: { backgroundColor: '#1a1a1a', padding: 16 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  legendText: { color: '#fff', fontSize: 13, flex: 1 },
});
