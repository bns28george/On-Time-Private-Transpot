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
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../../context/AuthContext';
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

export default function NewTripScreen() {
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
  const [isSaving, setIsSaving] = useState(false);
  const { token } = useAuth();
  const router = useRouter();

  useEffect(() => {
    fetchDrivers();
  }, []);

  const fetchDrivers = async () => {
    try {
      const response = await fetch(`${API_URL}/api/drivers`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (response.ok) {
        const data = await response.json();
        setDrivers(data);
      }
    } catch (error) {
      console.error('Error fetching drivers:', error);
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

      const response = await fetch(`${API_URL}/api/trips`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(tripData),
      });

      if (response.ok) {
        Alert.alert('Éxito', 'Viaje creado correctamente', [
          { text: 'OK', onPress: () => router.back() },
        ]);
      } else {
        const error = await response.json();
        Alert.alert('Error', error.detail || 'No se pudo crear el viaje');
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

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={24} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Nuevo Viaje</Text>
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
              placeholderTextColor="#888"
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
                placeholderTextColor="#888"
                value={stop.address}
                onChangeText={(text) => updateStop(index, text)}
                multiline
              />
            </View>
          ))}

          <TouchableOpacity style={styles.addStopButton} onPress={addStop}>
            <Ionicons name="add-circle" size={20} color="#4facfe" />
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
              placeholderTextColor="#888"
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
              <Ionicons name="calendar" size={20} color="#4facfe" />
              <Text style={styles.dateTimeText}>{formatDate(pickupTime)}</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.dateTimeButton}
              onPress={() => setShowTimePicker(true)}
            >
              <Ionicons name="time" size={20} color="#4facfe" />
              <Text style={styles.dateTimeText}>{formatTime(pickupTime)}</Text>
            </TouchableOpacity>
          </View>

          {showDatePicker && (
            <DateTimePicker
              value={pickupTime}
              mode="date"
              display="default"
              onChange={handleDateChange}
              minimumDate={new Date()}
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
            <Ionicons name="person" size={20} color="#4facfe" />
            <Text style={styles.driverSelectorText}>{getSelectedDriverName()}</Text>
            <Ionicons name="chevron-down" size={20} color="#888" />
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
              placeholderTextColor="#888"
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
                placeholderTextColor="#888"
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
                placeholderTextColor="#888"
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
              placeholderTextColor="#888"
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
            <ActivityIndicator color="#fff" />
          ) : (
            <>
              <Ionicons name="checkmark" size={22} color="#fff" />
              <Text style={styles.saveButtonText}>Crear Viaje</Text>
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
    backgroundColor: '#1a1a2e',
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
    color: '#aaa',
    fontSize: 14,
    flex: 1,
  },
  input: {
    backgroundColor: '#16213e',
    borderRadius: 12,
    padding: 16,
    color: '#fff',
    fontSize: 16,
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
    color: '#4facfe',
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
    backgroundColor: '#16213e',
    borderRadius: 12,
    padding: 16,
  },
  dateTimeText: {
    color: '#fff',
    fontSize: 15,
  },
  driverSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#16213e',
    borderRadius: 12,
    padding: 16,
  },
  driverSelectorText: {
    color: '#fff',
    fontSize: 16,
    flex: 1,
  },
  driverList: {
    backgroundColor: '#16213e',
    borderRadius: 12,
    marginTop: 8,
    overflow: 'hidden',
  },
  driverOption: {
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#0f3460',
  },
  driverOptionText: {
    color: '#aaa',
    fontSize: 15,
  },
  selectedDriver: {
    color: '#4facfe',
    fontWeight: '600',
  },
  row: {
    flexDirection: 'row',
  },
  saveButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#4facfe',
    borderRadius: 12,
    padding: 16,
    gap: 8,
  },
  saveButtonDisabled: {
    opacity: 0.7,
  },
  saveButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
});
