import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../../../context/AuthContext';
import DateTimePicker from '@react-native-community/datetimepicker';

const API_URL = process.env.EXPO_PUBLIC_BACKEND_URL;

interface Driver {
  id: string;
  name: string;
  username: string;
}

interface Stop {
  address: string;
  order: number;
}

interface Trip {
  id: string;
  pickup_address: string;
  dropoff_address: string;
  stops: Stop[];
  pickup_time: string;
  assigned_driver_id: string | null;
  driver_earnings: number;
  distance_miles: number | null;
  estimated_time_minutes: number | null;
  notes: string | null;
  status: string;
}

export default function EditTripScreen() {
  const { id } = useLocalSearchParams();
  const [trip, setTrip] = useState<Trip | null>(null);
  const [pickupAddress, setPickupAddress] = useState('');
  const [dropoffAddress, setDropoffAddress] = useState('');
  const [stops, setStops] = useState<Stop[]>([]);
  const [pickupTime, setPickupTime] = useState(new Date());
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showTimePicker, setShowTimePicker] = useState(false);
  const [selectedDriver, setSelectedDriver] = useState<string | null>(null);
  const [driverEarnings, setDriverEarnings] = useState('');
  const [distanceMiles, setDistanceMiles] = useState('');
  const [estimatedTime, setEstimatedTime] = useState('');
  const [notes, setNotes] = useState('');
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [showDriverPicker, setShowDriverPicker] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const { token } = useAuth();
  const router = useRouter();

  useEffect(() => {
    fetchTripAndDrivers();
  }, [id]);

  const fetchTripAndDrivers = async () => {
    try {
      // Fetch trip
      const tripResponse = await fetch(`${API_URL}/api/trips/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (tripResponse.ok) {
        const tripData = await tripResponse.json();
        setTrip(tripData);
        setPickupAddress(tripData.pickup_address);
        setDropoffAddress(tripData.dropoff_address);
        setStops(tripData.stops || []);
        setPickupTime(new Date(tripData.pickup_time));
        setSelectedDriver(tripData.assigned_driver_id);
        setDriverEarnings(tripData.driver_earnings?.toString() || '');
        setDistanceMiles(tripData.distance_miles?.toString() || '');
        setEstimatedTime(tripData.estimated_time_minutes?.toString() || '');
        setNotes(tripData.notes || '');
      }

      // Fetch drivers
      const driversResponse = await fetch(`${API_URL}/api/drivers`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (driversResponse.ok) {
        const driversData = await driversResponse.json();
        setDrivers(driversData);
      }
    } catch (error) {
      console.error('Error fetching data:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const addStop = () => {
    setStops([...stops, { address: '', order: stops.length + 1 }]);
  };

  const updateStop = (index: number, address: string) => {
    const newStops = [...stops];
    newStops[index].address = address;
    setStops(newStops);
  };

  const removeStop = (index: number) => {
    const newStops = stops.filter((_, i) => i !== index);
    newStops.forEach((stop, i) => (stop.order = i + 1));
    setStops(newStops);
  };

  const handleDateChange = (event: any, selectedDate?: Date) => {
    setShowDatePicker(false);
    if (selectedDate) {
      const newDate = new Date(pickupTime);
      newDate.setFullYear(selectedDate.getFullYear());
      newDate.setMonth(selectedDate.getMonth());
      newDate.setDate(selectedDate.getDate());
      setPickupTime(newDate);
    }
  };

  const handleTimeChange = (event: any, selectedTime?: Date) => {
    setShowTimePicker(false);
    if (selectedTime) {
      const newDate = new Date(pickupTime);
      newDate.setHours(selectedTime.getHours());
      newDate.setMinutes(selectedTime.getMinutes());
      setPickupTime(newDate);
    }
  };

  const saveTrip = async () => {
    if (!pickupAddress.trim() || !dropoffAddress.trim()) {
      Alert.alert('Error', 'Por favor ingresa las direcciones de recogida y dejada');
      return;
    }

    setIsSaving(true);
    try {
      const tripData = {
        pickup_address: pickupAddress.trim(),
        dropoff_address: dropoffAddress.trim(),
        stops: stops.filter((s) => s.address.trim()),
        pickup_time: pickupTime.toISOString(),
        assigned_driver_id: selectedDriver,
        driver_earnings: parseFloat(driverEarnings) || 0,
        distance_miles: distanceMiles ? parseFloat(distanceMiles) : null,
        estimated_time_minutes: estimatedTime ? parseInt(estimatedTime) : null,
        notes: notes.trim() || null,
      };

      const response = await fetch(`${API_URL}/api/trips/${id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(tripData),
      });

      if (response.ok) {
        Alert.alert('Éxito', 'Viaje actualizado correctamente', [
          { text: 'OK', onPress: () => router.back() },
        ]);
      } else {
        const error = await response.json();
        Alert.alert('Error', error.detail || 'No se pudo actualizar el viaje');
      }
    } catch (error) {
      Alert.alert('Error', 'Error de conexión');
    } finally {
      setIsSaving(false);
    }
  };

  const formatDate = (date: Date) => {
    return date.toLocaleDateString('es-ES', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  };

  const formatTime = (date: Date) => {
    return date.toLocaleTimeString('es-ES', {
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const getSelectedDriverName = () => {
    const driver = drivers.find((d) => d.id === selectedDriver);
    return driver ? driver.name : 'Seleccionar chofer';
  };

  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#c9a227" />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={24} color="#c9a227" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Editar Viaje</Text>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Ruta</Text>

          <View style={styles.formGroup}>
            <View style={styles.labelRow}>
              <Ionicons name="location" size={18} color="#27ae60" />
              <Text style={styles.label}>Dirección de Recogida *</Text>
            </View>
            <TextInput
              style={styles.input}
              placeholder="Ingresa la dirección de recogida"
              placeholderTextColor="#666"
              value={pickupAddress}
              onChangeText={setPickupAddress}
              multiline
            />
          </View>

          {stops.map((stop, index) => (
            <View key={index} style={styles.formGroup}>
              <View style={styles.labelRow}>
                <Ionicons name="navigate" size={18} color="#f39c12" />
                <Text style={styles.label}>Parada {index + 1}</Text>
                <TouchableOpacity onPress={() => removeStop(index)}>
                  <Ionicons name="close-circle" size={20} color="#e74c3c" />
                </TouchableOpacity>
              </View>
              <TextInput
                style={styles.input}
                placeholder="Dirección de la parada"
                placeholderTextColor="#666"
                value={stop.address}
                onChangeText={(text) => updateStop(index, text)}
                multiline
              />
            </View>
          ))}

          <TouchableOpacity style={styles.addStopButton} onPress={addStop}>
            <Ionicons name="add-circle" size={20} color="#c9a227" />
            <Text style={styles.addStopText}>Agregar Parada</Text>
          </TouchableOpacity>

          <View style={styles.formGroup}>
            <View style={styles.labelRow}>
              <Ionicons name="flag" size={18} color="#e74c3c" />
              <Text style={styles.label}>Dirección de Dejada *</Text>
            </View>
            <TextInput
              style={styles.input}
              placeholder="Ingresa la dirección de dejada"
              placeholderTextColor="#666"
              value={dropoffAddress}
              onChangeText={setDropoffAddress}
              multiline
            />
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Horario</Text>

          <View style={styles.dateTimeRow}>
            <TouchableOpacity
              style={styles.dateTimeButton}
              onPress={() => setShowDatePicker(true)}
            >
              <Ionicons name="calendar" size={20} color="#c9a227" />
              <Text style={styles.dateTimeText}>{formatDate(pickupTime)}</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.dateTimeButton}
              onPress={() => setShowTimePicker(true)}
            >
              <Ionicons name="time" size={20} color="#c9a227" />
              <Text style={styles.dateTimeText}>{formatTime(pickupTime)}</Text>
            </TouchableOpacity>
          </View>

          {showDatePicker && (
            <DateTimePicker
              value={pickupTime}
              mode="date"
              display="default"
              onChange={handleDateChange}
            />
          )}

          {showTimePicker && (
            <DateTimePicker
              value={pickupTime}
              mode="time"
              display="default"
              onChange={handleTimeChange}
            />
          )}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Asignación</Text>

          <TouchableOpacity
            style={styles.driverSelector}
            onPress={() => setShowDriverPicker(!showDriverPicker)}
          >
            <Ionicons name="person" size={20} color="#c9a227" />
            <Text style={styles.driverSelectorText}>{getSelectedDriverName()}</Text>
            <Ionicons name="chevron-down" size={20} color="#666" />
          </TouchableOpacity>

          {showDriverPicker && (
            <View style={styles.driverList}>
              <TouchableOpacity
                style={styles.driverOption}
                onPress={() => {
                  setSelectedDriver(null);
                  setShowDriverPicker(false);
                }}
              >
                <Text style={[styles.driverOptionText, !selectedDriver && styles.selectedDriver]}>
                  Sin asignar
                </Text>
              </TouchableOpacity>
              {drivers.map((driver) => (
                <TouchableOpacity
                  key={driver.id}
                  style={styles.driverOption}
                  onPress={() => {
                    setSelectedDriver(driver.id);
                    setShowDriverPicker(false);
                  }}
                >
                  <Text
                    style={[
                      styles.driverOptionText,
                      selectedDriver === driver.id && styles.selectedDriver,
                    ]}
                  >
                    {driver.name}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          )}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Detalles del Viaje</Text>

          <View style={styles.formGroup}>
            <Text style={styles.label}>Monto del Chofer ($)</Text>
            <TextInput
              style={styles.input}
              placeholder="0.00"
              placeholderTextColor="#666"
              value={driverEarnings}
              onChangeText={setDriverEarnings}
              keyboardType="decimal-pad"
            />
          </View>

          <View style={styles.row}>
            <View style={[styles.formGroup, { flex: 1, marginRight: 8 }]}>
              <Text style={styles.label}>Distancia (millas)</Text>
              <TextInput
                style={styles.input}
                placeholder="Opcional"
                placeholderTextColor="#666"
                value={distanceMiles}
                onChangeText={setDistanceMiles}
                keyboardType="decimal-pad"
              />
            </View>

            <View style={[styles.formGroup, { flex: 1, marginLeft: 8 }]}>
              <Text style={styles.label}>Tiempo (min)</Text>
              <TextInput
                style={styles.input}
                placeholder="Opcional"
                placeholderTextColor="#666"
                value={estimatedTime}
                onChangeText={setEstimatedTime}
                keyboardType="number-pad"
              />
            </View>
          </View>

          <View style={styles.formGroup}>
            <Text style={styles.label}>Notas</Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              placeholder="Notas adicionales (opcional)"
              placeholderTextColor="#666"
              value={notes}
              onChangeText={setNotes}
              multiline
              numberOfLines={3}
            />
          </View>
        </View>

        <TouchableOpacity
          style={[styles.saveButton, isSaving && styles.saveButtonDisabled]}
          onPress={saveTrip}
          disabled={isSaving}
        >
          {isSaving ? (
            <ActivityIndicator color="#000" />
          ) : (
            <>
              <Ionicons name="checkmark" size={22} color="#000" />
              <Text style={styles.saveButtonText}>Guardar Cambios</Text>
            </>
          )}
        </TouchableOpacity>

        <View style={{ height: 40 }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#000',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 60,
    paddingBottom: 16,
    backgroundColor: '#1a1a1a',
  },
  headerTitle: {
    color: '#c9a227',
    fontSize: 18,
    fontWeight: 'bold',
  },
  content: {
    flex: 1,
    padding: 16,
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
  formGroup: {
    marginBottom: 16,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  label: {
    color: '#999',
    fontSize: 14,
    flex: 1,
  },
  input: {
    backgroundColor: '#1a1a1a',
    borderRadius: 12,
    padding: 16,
    color: '#fff',
    fontSize: 16,
    borderWidth: 1,
    borderColor: '#333',
  },
  textArea: {
    minHeight: 80,
    textAlignVertical: 'top',
  },
  addStopButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 12,
  },
  addStopText: {
    color: '#c9a227',
    fontSize: 14,
    fontWeight: '500',
  },
  dateTimeRow: {
    flexDirection: 'row',
    gap: 12,
  },
  dateTimeButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#1a1a1a',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: '#333',
  },
  dateTimeText: {
    color: '#fff',
    fontSize: 15,
  },
  driverSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#1a1a1a',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: '#333',
  },
  driverSelectorText: {
    color: '#fff',
    fontSize: 16,
    flex: 1,
  },
  driverList: {
    backgroundColor: '#1a1a1a',
    borderRadius: 12,
    marginTop: 8,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#333',
  },
  driverOption: {
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#333',
  },
  driverOptionText: {
    color: '#999',
    fontSize: 15,
  },
  selectedDriver: {
    color: '#c9a227',
    fontWeight: '600',
  },
  row: {
    flexDirection: 'row',
  },
  saveButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#c9a227',
    borderRadius: 12,
    padding: 16,
    gap: 8,
  },
  saveButtonDisabled: {
    opacity: 0.7,
  },
  saveButtonText: {
    color: '#000',
    fontSize: 16,
    fontWeight: '600',
  },
});
