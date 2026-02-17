#!/usr/bin/env python3

import requests
import json
from datetime import datetime, timedelta
import uuid

# Configuration
BACKEND_URL = "https://trip-manager-49.preview.emergentagent.com/api"
HEADERS = {"Content-Type": "application/json"}

class Colors:
    GREEN = '\033[92m'
    RED = '\033[91m'
    YELLOW = '\033[93m'
    BLUE = '\033[94m'
    END = '\033[0m'

def log_test(test_name, status, details=""):
    color = Colors.GREEN if status == "✅ PASS" else Colors.RED if status == "❌ FAIL" else Colors.YELLOW
    print(f"{color}{status}{Colors.END} {test_name}")
    if details:
        print(f"   {details}")

def make_request(method, endpoint, headers=None, data=None):
    """Make HTTP request with error handling"""
    url = f"{BACKEND_URL}{endpoint}"
    try:
        if method.upper() == "GET":
            response = requests.get(url, headers=headers or HEADERS)
        elif method.upper() == "POST":
            response = requests.post(url, headers=headers or HEADERS, data=json.dumps(data) if data else None)
        elif method.upper() == "PUT":
            response = requests.put(url, headers=headers or HEADERS, data=json.dumps(data) if data else None)
        elif method.upper() == "DELETE":
            response = requests.delete(url, headers=headers or HEADERS)
        
        return response
    except requests.exceptions.RequestException as e:
        print(f"❌ Request failed: {e}")
        return None

def test_seed_admin():
    """Test POST /api/auth/seed-admin"""
    print(f"\n{Colors.BLUE}=== Testing Admin Seed API ==={Colors.END}")
    
    response = make_request("POST", "/auth/seed-admin")
    if response is None:
        log_test("Admin Seed API", "❌ FAIL", "Request failed")
        return False
        
    if response.status_code == 200:
        data = response.json()
        if "message" in data and ("Admin created" in data["message"] or "Admin already exists" in data["message"]):
            log_test("Admin Seed API", "✅ PASS", f"Response: {data}")
            return True
        else:
            log_test("Admin Seed API", "❌ FAIL", f"Unexpected response: {data}")
            return False
    else:
        log_test("Admin Seed API", "❌ FAIL", f"Status: {response.status_code}, Response: {response.text}")
        return False

def test_admin_login():
    """Test POST /api/auth/login with admin credentials"""
    print(f"\n{Colors.BLUE}=== Testing Admin Login API ==={Colors.END}")
    
    login_data = {
        "username": "admin",
        "password": "admin123"
    }
    
    response = make_request("POST", "/auth/login", data=login_data)
    if response is None:
        log_test("Admin Login API", "❌ FAIL", "Request failed")
        return None
        
    if response.status_code == 200:
        data = response.json()
        if "access_token" in data and "user" in data:
            log_test("Admin Login API", "✅ PASS", f"Login successful, user: {data['user']['username']}")
            return data["access_token"]
        else:
            log_test("Admin Login API", "❌ FAIL", f"Missing token or user in response: {data}")
            return None
    else:
        log_test("Admin Login API", "❌ FAIL", f"Status: {response.status_code}, Response: {response.text}")
        return None

def test_get_drivers(auth_token):
    """Test GET /api/drivers with auth token"""
    print(f"\n{Colors.BLUE}=== Testing Get Drivers API ==={Colors.END}")
    
    headers = {
        **HEADERS,
        "Authorization": f"Bearer {auth_token}"
    }
    
    response = make_request("GET", "/drivers", headers=headers)
    if response is None:
        log_test("Get Drivers API", "❌ FAIL", "Request failed")
        return False
        
    if response.status_code == 200:
        data = response.json()
        log_test("Get Drivers API", "✅ PASS", f"Retrieved {len(data)} drivers")
        return True
    else:
        log_test("Get Drivers API", "❌ FAIL", f"Status: {response.status_code}, Response: {response.text}")
        return False

def test_register_driver(auth_token):
    """Test POST /api/auth/register to create a driver"""
    print(f"\n{Colors.BLUE}=== Testing Register Driver API ==={Colors.END}")
    
    headers = {
        **HEADERS,
        "Authorization": f"Bearer {auth_token}"
    }
    
    # Generate unique username to avoid conflicts
    unique_id = str(uuid.uuid4())[:8]
    driver_data = {
        "username": f"testdriver_{unique_id}",
        "password": "driver123",
        "name": f"Test Driver {unique_id}",
        "phone": "+1234567890",
        "role": "driver"
    }
    
    response = make_request("POST", "/auth/register", headers=headers, data=driver_data)
    if response is None:
        log_test("Register Driver API", "❌ FAIL", "Request failed")
        return None
        
    if response.status_code == 200:
        data = response.json()
        if "id" in data and data.get("role") == "driver":
            log_test("Register Driver API", "✅ PASS", f"Driver created: {data['name']} ({data['username']})")
            return data["id"]
        else:
            log_test("Register Driver API", "❌ FAIL", f"Invalid response format: {data}")
            return None
    else:
        log_test("Register Driver API", "❌ FAIL", f"Status: {response.status_code}, Response: {response.text}")
        return None

def test_create_trip(auth_token, driver_id=None):
    """Test POST /api/trips to create a trip"""
    print(f"\n{Colors.BLUE}=== Testing Create Trip API ==={Colors.END}")
    
    headers = {
        **HEADERS,
        "Authorization": f"Bearer {auth_token}"
    }
    
    # Create trip with realistic data
    pickup_time = datetime.now() + timedelta(hours=2)
    trip_data = {
        "pickup_address": "123 Main Street, Downtown Area",
        "dropoff_address": "456 Oak Avenue, Uptown District",
        "stops": [
            {"address": "789 Pine Road, Midtown", "order": 1},
            {"address": "321 Elm Street, Business District", "order": 2}
        ],
        "pickup_time": pickup_time.isoformat(),
        "assigned_driver_id": driver_id,
        "driver_earnings": 45.50,
        "distance_miles": 12.5,
        "estimated_time_minutes": 25,
        "notes": "Customer requested AC and preferred music"
    }
    
    response = make_request("POST", "/trips", headers=headers, data=trip_data)
    if response is None:
        log_test("Create Trip API", "❌ FAIL", "Request failed")
        return None
        
    if response.status_code == 200:
        data = response.json()
        if "id" in data and "pickup_address" in data:
            status = "assigned" if driver_id else "pending"
            log_test("Create Trip API", "✅ PASS", f"Trip created with ID: {data['id']}, Status: {data['status']}")
            return data["id"]
        else:
            log_test("Create Trip API", "❌ FAIL", f"Invalid response format: {data}")
            return None
    else:
        log_test("Create Trip API", "❌ FAIL", f"Status: {response.status_code}, Response: {response.text}")
        return None

def test_get_trips(auth_token):
    """Test GET /api/trips with auth token"""
    print(f"\n{Colors.BLUE}=== Testing Get Trips API ==={Colors.END}")
    
    headers = {
        **HEADERS,
        "Authorization": f"Bearer {auth_token}"
    }
    
    response = make_request("GET", "/trips", headers=headers)
    if response is None:
        log_test("Get Trips API", "❌ FAIL", "Request failed")
        return False
        
    if response.status_code == 200:
        data = response.json()
        log_test("Get Trips API", "✅ PASS", f"Retrieved {len(data)} trips")
        return True
    else:
        log_test("Get Trips API", "❌ FAIL", f"Status: {response.status_code}, Response: {response.text}")
        return False

def test_update_trip_status(auth_token, trip_id):
    """Test PUT /api/trips/{id}/status to update trip status"""
    print(f"\n{Colors.BLUE}=== Testing Update Trip Status API ==={Colors.END}")
    
    headers = {
        **HEADERS,
        "Authorization": f"Bearer {auth_token}"
    }
    
    status_data = {
        "status": "accepted"
    }
    
    response = make_request("PUT", f"/trips/{trip_id}/status", headers=headers, data=status_data)
    if response is None:
        log_test("Update Trip Status API", "❌ FAIL", "Request failed")
        return False
        
    if response.status_code == 200:
        data = response.json()
        if data.get("status") == "accepted":
            log_test("Update Trip Status API", "✅ PASS", f"Trip status updated to: {data['status']}")
            return True
        else:
            log_test("Update Trip Status API", "❌ FAIL", f"Status not updated properly: {data.get('status')}")
            return False
    else:
        log_test("Update Trip Status API", "❌ FAIL", f"Status: {response.status_code}, Response: {response.text}")
        return False

def main():
    """Run all tests in sequence"""
    print(f"{Colors.YELLOW}{'='*60}")
    print("🚗 RIDESHARE ADMIN BACKEND API TESTING")
    print(f"Backend URL: {BACKEND_URL}")
    print(f"{'='*60}{Colors.END}")
    
    # Test results tracking
    test_results = {}
    
    # 1. Test Admin Seed
    test_results["seed_admin"] = test_seed_admin()
    
    # 2. Test Admin Login
    auth_token = test_admin_login()
    test_results["admin_login"] = auth_token is not None
    
    if not auth_token:
        print(f"\n{Colors.RED}❌ Cannot proceed with remaining tests - admin login failed{Colors.END}")
        return
    
    # 3. Test Get Drivers
    test_results["get_drivers"] = test_get_drivers(auth_token)
    
    # 4. Test Register Driver
    driver_id = test_register_driver(auth_token)
    test_results["register_driver"] = driver_id is not None
    
    # 5. Test Create Trip
    trip_id = test_create_trip(auth_token, driver_id)
    test_results["create_trip"] = trip_id is not None
    
    # 6. Test Get Trips
    test_results["get_trips"] = test_get_trips(auth_token)
    
    # 7. Test Update Trip Status (only if trip was created)
    if trip_id:
        test_results["update_trip_status"] = test_update_trip_status(auth_token, trip_id)
    else:
        test_results["update_trip_status"] = False
        log_test("Update Trip Status API", "⚠️ SKIP", "No trip ID available for testing")
    
    # Print Summary
    print(f"\n{Colors.YELLOW}{'='*60}")
    print("📊 TEST SUMMARY")
    print(f"{'='*60}{Colors.END}")
    
    passed = sum(1 for result in test_results.values() if result)
    total = len(test_results)
    
    for test_name, result in test_results.items():
        status = "✅ PASS" if result else "❌ FAIL"
        color = Colors.GREEN if result else Colors.RED
        print(f"{color}{status}{Colors.END} {test_name.replace('_', ' ').title()}")
    
    print(f"\n{Colors.BLUE}Overall: {passed}/{total} tests passed{Colors.END}")
    
    if passed == total:
        print(f"{Colors.GREEN}🎉 All tests passed! Backend API is fully functional.{Colors.END}")
    else:
        print(f"{Colors.RED}⚠️  {total - passed} test(s) failed. Please check the errors above.{Colors.END}")

if __name__ == "__main__":
    main()