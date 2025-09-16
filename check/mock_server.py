# mock_server.py
from flask import Flask, jsonify, request
from flask_cors import CORS

app = Flask(__name__)
CORS(app)

@app.route('/api/employee/login', methods=['POST'])
def employee_login():
    return jsonify({
        "success": True,
        "token": "mock_token_123",
        "employee": {
            "id": 1,
            "username": "admin",
            "email": "admin@example.com"
        }
    })

@app.route('/api/attendance/log', methods=['POST'])
def attendance_log():
    return jsonify({"success": True})

@app.route('/api/products/<barcode>', methods=['GET'])
def get_product(barcode):
    return jsonify({
        "barcode": barcode,
        "name": f"Test Product {barcode}",
        "price": 9.99
    })

# Add other endpoints as needed

if __name__ == '__main__':
    app.run(debug=True, port=5001)