import React from 'react';
import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../context/AuthContext';
import { Redirect } from 'expo-router';

export default function DriverLayout() {
  const { user, isLoading } = useAuth();

  if (isLoading) return null;
  if (!user || user.role !== 'driver') {
    return <Redirect href="/" />;
  }

  return (
    <Tabs
      screenOptions={{
        tabBarStyle: {
          backgroundColor: '#1a1a1a',
          borderTopColor: '#333',
          height: 60,
          paddingBottom: 8,
          paddingTop: 8,
        },
        tabBarActiveTintColor: '#c9a227',
        tabBarInactiveTintColor: '#666',
        headerStyle: {
          backgroundColor: '#000',
        },
        headerTintColor: '#c9a227',
        headerTitleStyle: {
          fontWeight: 'bold',
        },
        headerTitle: 'ON TIME PRIVATE TRANSPORT',
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Mis Viajes',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="car" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="earnings"
        options={{
          title: 'Ganancias',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="cash" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Perfil',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="person-circle" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="trip/[id]"
        options={{
          href: null,
          headerTitle: 'Detalle del Viaje',
        }}
      />
    </Tabs>
  );
}
