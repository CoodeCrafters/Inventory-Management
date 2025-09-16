import tkinter as tk
from tkinter import ttk, messagebox
import requests
import json
from datetime import datetime
import bluetooth
import smtplib
import random
import logging

# Set up logging
logging.basicConfig(level=logging.DEBUG, format='%(asctime)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

class POSSystem:
    def __init__(self, root):
        self.root = root
        self.root.title("POS System - Employee Login")
        self.root.geometry("800x600")
        
        # API endpoints (to be configured)
        self.api_base = "http://127.0.0.1:5000/api/"
        self.auth_token = None
        self.current_employee = None
        self.cart_items = []
        
        self.show_login_screen()
    
    def api_request(self, endpoint, method="GET", data=None):
        """Generic API request function with enhanced error logging"""
        url = self.api_base + endpoint
        headers = {}
        
        if self.auth_token:
            headers["Authorization"] = f"Bearer {self.auth_token}"
        
        try:
            logger.debug(f"Making {method} request to {url}")
            logger.debug(f"Headers: {headers}")
            logger.debug(f"Data: {data}")
            
            if method == "GET":
                response = requests.get(url, headers=headers, params=data, timeout=10)
            elif method == "POST":
                headers["Content-Type"] = "application/json"
                response = requests.post(url, headers=headers, data=json.dumps(data), timeout=10)
            elif method == "PUT":
                headers["Content-Type"] = "application/json"
                response = requests.put(url, headers=headers, data=json.dumps(data), timeout=10)
            
            logger.debug(f"Response status code: {response.status_code}")
            logger.debug(f"Response text: {response.text}")
            
            # Check for HTTP errors
            response.raise_for_status()
            
            return response.json()
            
        except requests.exceptions.Timeout:
            error_msg = f"Request to {url} timed out after 10 seconds"
            logger.error(error_msg)
            messagebox.showerror("API Timeout", "The server is taking too long to respond. Please try again.")
            return None
            
        except requests.exceptions.ConnectionError:
            error_msg = f"Failed to connect to {url}. Server may be down or URL incorrect."
            logger.error(error_msg)
            messagebox.showerror("Connection Error", "Cannot connect to the server. Please check your connection and try again.")
            return None
            
        except requests.exceptions.HTTPError as e:
            error_msg = f"HTTP error occurred: {str(e)}"
            logger.error(error_msg)
            if response.status_code == 401:
                messagebox.showerror("Authentication Error", "Your session has expired. Please login again.")
                self.logout()
            else:
                messagebox.showerror("Server Error", f"Server returned error: {response.status_code}")
            return None
            
        except requests.exceptions.RequestException as e:
            error_msg = f"Request exception occurred: {str(e)}"
            logger.error(error_msg)
            messagebox.showerror("Network Error", "A network error occurred. Please check your connection.")
            return None
            
        except json.JSONDecodeError as e:
            error_msg = f"Failed to parse JSON response: {str(e)}. Response text: {response.text}"
            logger.error(error_msg)
            messagebox.showerror("Data Error", "Received invalid data from the server.")
            return None
            
        except Exception as e:
            error_msg = f"Unexpected error during API request: {str(e)}"
            logger.error(error_msg)
            messagebox.showerror("Unexpected Error", "An unexpected error occurred.")
            return None
    
    def show_login_screen(self):
        # Clear the window
        for widget in self.root.winfo_children():
            widget.destroy()
        
        # Login form
        tk.Label(self.root, text="Employee Login", font=("Arial", 16)).pack(pady=20)
        
        tk.Label(self.root, text="Username:").pack()
        self.username_entry = tk.Entry(self.root, width=30)
        self.username_entry.pack(pady=5)
        
        tk.Label(self.root, text="Password:").pack()
        self.password_entry = tk.Entry(self.root, width=30, show="*")
        self.password_entry.pack(pady=5)
        
        tk.Button(self.root, text="Login", command=self.employee_login).pack(pady=20)
    
    def employee_login(self):
        username = self.username_entry.get()
        password = self.password_entry.get()
        
        if not username or not password:
            messagebox.showerror("Input Error", "Please enter both username and password")
            return
        
        # API call to authenticate employee
        response = self.api_request("employee/login", "POST", {
            "username": username,
            "password": password
        })
        
        if response and response.get("success"):
            self.auth_token = response.get("token")
            self.current_employee = response.get("employee")
            
            # Record login time
            attendance_response = self.api_request("attendance/log", "POST", {
                "employee_id": self.current_employee["id"],
                "action": "login"
            })
            
            if not attendance_response or not attendance_response.get("success"):
                messagebox.showwarning("Warning", "Failed to record login time")
            
            # Send verification code
            verification_code = str(random.randint(100000, 999999))
            self.send_verification_code(verification_code)
            
            self.show_verification_screen(verification_code)
        else:
            error_msg = response.get("message", "Invalid username or password") if response else "Login failed"
            messagebox.showerror("Login Failed", error_msg)
    
    def send_verification_code(self, code):
        # This would send the code to the employee's registered email
        # Implementation depends on your email service
        try:
            # Example using SMTP (configure with your email settings)
            server = smtplib.SMTP('smtp.gmail.com', 587)
            server.starttls()
            server.login("your_email@gmail.com", "your_password")
            
            message = f"Subject: POS Verification Code\n\nYour verification code is: {code}"
            server.sendmail("your_email@gmail.com", self.current_employee["email"], message)
            server.quit()
            
            logger.info(f"Verification code {code} sent to {self.current_employee['email']}")
        except Exception as e:
            error_msg = f"Failed to send verification code: {str(e)}"
            logger.error(error_msg)
            # Continue anyway since this might be a configuration issue
            messagebox.showwarning("Email Warning", "Could not send verification email. Using code: " + code)
    
    def show_verification_screen(self, expected_code):
        for widget in self.root.winfo_children():
            widget.destroy()
        
        tk.Label(self.root, text="Two-Step Verification", font=("Arial", 16)).pack(pady=20)
        tk.Label(self.root, text="Enter the verification code sent to your email:").pack()
        
        self.verification_entry = tk.Entry(self.root, width=30)
        self.verification_entry.pack(pady=10)
        
        tk.Button(self.root, text="Verify", command=lambda: self.verify_code(expected_code)).pack(pady=10)
    
    def verify_code(self, expected_code):
        entered_code = self.verification_entry.get()
        
        if entered_code == expected_code:
            self.show_main_screen()
        else:
            messagebox.showerror("Verification Failed", "Invalid verification code")
    
    def show_main_screen(self):
        for widget in self.root.winfo_children():
            widget.destroy()
        
        # Create tabs for different functionalities
        tab_control = ttk.Notebook(self.root)
        
        # Sales Tab
        sales_tab = ttk.Frame(tab_control)
        self.setup_sales_tab(sales_tab)
        tab_control.add(sales_tab, text='Sales')
        
        # History Tab
        history_tab = ttk.Frame(tab_control)
        self.setup_history_tab(history_tab)
        tab_control.add(history_tab, text='Order History')
        
        # Attendance Tab
        attendance_tab = ttk.Frame(tab_control)
        self.setup_attendance_tab(attendance_tab)
        tab_control.add(attendance_tab, text='Attendance')
        
        tab_control.pack(expand=1, fill="both")
        
        # Logout button
        tk.Button(self.root, text="Logout", command=self.logout).pack(pady=10)
    
    def setup_sales_tab(self, parent):
        # Customer information
        tk.Label(parent, text="Customer Information", font=("Arial", 12)).grid(row=0, column=0, columnspan=2, pady=10)
        
        tk.Label(parent, text="Name:").grid(row=1, column=0, sticky="e", padx=5, pady=5)
        self.customer_name = tk.Entry(parent)
        self.customer_name.grid(row=1, column=1, padx=5, pady=5)
        
        tk.Label(parent, text="Phone:").grid(row=2, column=0, sticky="e", padx=5, pady=5)
        self.customer_phone = tk.Entry(parent)
        self.customer_phone.grid(row=2, column=1, padx=5, pady=5)
        
        tk.Label(parent, text="Email:").grid(row=3, column=0, sticky="e", padx=5, pady=5)
        self.customer_email = tk.Entry(parent)
        self.customer_email.grid(row=3, column=1, padx=5, pady=5)
        
        # Barcode scanning section
        tk.Label(parent, text="Product Scanning", font=("Arial", 12)).grid(row=4, column=0, columnspan=2, pady=10)
        
        # Bluetooth device selection
        tk.Label(parent, text="Scanner Device:").grid(row=5, column=0, sticky="e", padx=5, pady=5)
        self.scanner_var = tk.StringVar()
        devices = self.get_bluetooth_devices()
        scanner_dropdown = ttk.Combobox(parent, textvariable=self.scanner_var, values=devices)
        scanner_dropdown.grid(row=5, column=1, padx=5, pady=5)
        
        # Manual barcode entry
        tk.Label(parent, text="Manual Barcode:").grid(row=6, column=0, sticky="e", padx=5, pady=5)
        self.manual_barcode = tk.Entry(parent)
        self.manual_barcode.grid(row=6, column=1, padx=5, pady=5)
        self.manual_barcode.bind('<Return>', self.add_product_manual)
        
        tk.Button(parent, text="Add Product", command=self.add_product_manual).grid(row=7, column=1, pady=5)
        
        # Cart display
        tk.Label(parent, text="Cart Items", font=("Arial", 12)).grid(row=8, column=0, columnspan=2, pady=10)
        
        columns = ("Product", "Price", "Quantity", "Total")
        self.cart_tree = ttk.Treeview(parent, columns=columns, show="headings", height=10)
        
        for col in columns:
            self.cart_tree.heading(col, text=col)
            self.cart_tree.column(col, width=100)
        
        self.cart_tree.grid(row=9, column=0, columnspan=2, padx=5, pady=5)
        
        # Order summary
        tk.Label(parent, text="Order Summary", font=("Arial", 12)).grid(row=10, column=0, columnspan=2, pady=10)
        
        tk.Label(parent, text="Subtotal:").grid(row=11, column=0, sticky="e", padx=5, pady=5)
        self.subtotal_var = tk.StringVar(value="$0.00")
        tk.Label(parent, textvariable=self.subtotal_var).grid(row=11, column=1, sticky="w", padx=5, pady=5)
        
        tk.Label(parent, text="Discount:").grid(row=12, column=0, sticky="e", padx=5, pady=5)
        self.discount_entry = tk.Entry(parent)
        self.discount_entry.insert(0, "0")
        self.discount_entry.grid(row=12, column=1, padx=5, pady=5)
        self.discount_entry.bind('<KeyRelease>', self.update_totals)
        
        tk.Label(parent, text="Total:").grid(row=13, column=0, sticky="e", padx=5, pady=5)
        self.total_var = tk.StringVar(value="$0.00")
        tk.Label(parent, textvariable=self.total_var).grid(row=13, column=1, sticky="w", padx=5, pady=5)
        
        # Payment method
        tk.Label(parent, text="Payment Method:").grid(row=14, column=0, sticky="e", padx=5, pady=5)
        self.payment_var = tk.StringVar(value="Cash")
        payment_options = ttk.Combobox(parent, textvariable=self.payment_var, 
                                      values=["Cash", "Debit Card", "Credit Card", "UPI"])
        payment_options.grid(row=14, column=1, padx=5, pady=5)
        
        # Action buttons
        tk.Button(parent, text="Complete Sale", command=self.complete_sale).grid(row=15, column=0, pady=10)
        tk.Button(parent, text="Clear Cart", command=self.clear_cart).grid(row=15, column=1, pady=10)
    
    def get_bluetooth_devices(self):
        # This would scan for available Bluetooth devices
        try:
            nearby_devices = bluetooth.discover_devices(lookup_names=True)
            return [f"{name} ({addr})" for addr, name in nearby_devices]
        except Exception as e:
            logger.error(f"Bluetooth device discovery failed: {str(e)}")
            return ["No Bluetooth devices found"]
    
    def add_product_manual(self):
        try:
            barcode = self.barcode_entry.get().strip()
            if not barcode:
                messagebox.showwarning("Input Error", "Please enter a barcode")
                return
        
        # Make API request
            response = self.make_request("GET", f"/api/products/barcode/{barcode}")
        
            if response and response.get("success"):
                product_data = response["data"]  # This is where the actual product data is
            
                product_info = {
                    "name": product_data["name"],
                    "price": float(product_data["price"]),
                    "barcode": product_data["barcode"],
                    "stock": product_data["stock"]
                }
            
            # Add the product to cart
                self.add_to_cart(product_info)
            
            # Clear the barcode entry
                self.barcode_entry.delete(0, tk.END)
            else:
                messagebox.showerror("Error", "Product not found or error fetching product")
            
        except KeyError as e:
            print(f"KeyError: {e} - Response structure: {response}")
            messagebox.showerror("Error", f"Unexpected response format: {e}")
        except Exception as e:
            print(f"Error in add_product_manual: {e}")
            messagebox.showerror("Error", f"Failed to add product: {e}")
    
    def update_cart_display(self):
        # Clear the treeview
        for item in self.cart_tree.get_children():
            self.cart_tree.delete(item)
        
        # Add items to treeview
        for item in self.cart_items:
            total = item["price"] * item["quantity"]
            self.cart_tree.insert("", "end", values=(
                item["name"], 
                f"${item['price']:.2f}", 
                item["quantity"], 
                f"${total:.2f}"
            ))
        
        self.update_totals()
    
    def update_totals(self, event=None):
        subtotal = sum(item["price"] * item["quantity"] for item in self.cart_items)
        
        try:
            discount = float(self.discount_entry.get() or 0)
        except ValueError:
            discount = 0
            self.discount_entry.delete(0, tk.END)
            self.discount_entry.insert(0, "0")
        
        total = subtotal - discount
        
        self.subtotal_var.set(f"${subtotal:.2f}")
        self.total_var.set(f"${total:.2f}")
    
    def clear_cart(self):
        self.cart_items = []
        self.update_cart_display()
        self.customer_name.delete(0, tk.END)
        self.customer_phone.delete(0, tk.END)
        self.customer_email.delete(0, tk.END)
        self.discount_entry.delete(0, tk.END)
        self.discount_entry.insert(0, "0")
        self.payment_var.set("Cash")
    
    def complete_sale(self):
        if not self.cart_items:
            messagebox.showwarning("Warning", "Cart is empty")
            return
        
        # Prepare order data
        order_data = {
            "employee_id": self.current_employee["id"],
            "customer_name": self.customer_name.get(),
            "customer_phone": self.customer_phone.get(),
            "customer_email": self.customer_email.get(),
            "items": self.cart_items,
            "subtotal": float(self.subtotal_var.get().replace("$", "")),
            "discount": float(self.discount_entry.get() or 0),
            "total": float(self.total_var.get().replace("$", "")),
            "payment_method": self.payment_var.get()
        }
        
        # API call to save order
        response = self.api_request("orders", "POST", order_data)
        
        if response and response.get("success"):
            messagebox.showinfo("Success", "Order completed successfully")
            self.clear_cart()
        else:
            error_msg = response.get("message", "Failed to complete order") if response else "Failed to complete order"
            messagebox.showerror("Error", error_msg)
    
    def setup_history_tab(self, parent):
        # Date range selection
        tk.Label(parent, text="Start Date:").grid(row=0, column=0, padx=5, pady=5)
        self.start_date = tk.Entry(parent)
        self.start_date.grid(row=0, column=1, padx=5, pady=5)
        self.start_date.insert(0, datetime.now().strftime("%Y-%m-%d"))
        
        tk.Label(parent, text="End Date:").grid(row=0, column=2, padx=5, pady=5)
        self.end_date = tk.Entry(parent)
        self.end_date.grid(row=0, column=3, padx=5, pady=5)
        self.end_date.insert(0, datetime.now().strftime("%Y-%m-%d"))
        
        tk.Button(parent, text="Load Orders", command=self.load_order_history).grid(row=0, column=4, padx=5, pady=5)
        
        # Orders table
        columns = ("Order ID", "Date", "Customer", "Total", "Payment Method")
        self.history_tree = ttk.Treeview(parent, columns=columns, show="headings", height=20)
        
        for col in columns:
            self.history_tree.heading(col, text=col)
            self.history_tree.column(col, width=120)
        
        self.history_tree.grid(row=1, column=0, columnspan=5, padx=5, pady=5)
    
    def load_order_history(self):
    # API call to get order history
        params = {
            "employee_id": self.current_employee["id"],
            "start_date": self.start_date.get(),
            "end_date": self.end_date.get()
    }
    
        response = self.api_request("orders", "GET", params)
    
    # Clear the treeview
        for item in self.history_tree.get_children():
            self.history_tree.delete(item)
    
    # Add orders to treeview
        if response and response.get("success"):
            orders = response.get("data", [])
            for order in orders:
                self.history_tree.insert("", "end", values=(
                    order.get("id", ""),
                    order.get("order_date", ""),
                    order.get("customer_name", ""),
                    f"${order.get('total', 0):.2f}",
                    order.get("payment_method", "")
                ))
        else:
            messagebox.showinfo("No Data", "No orders found for the selected date range")
    
    def setup_attendance_tab(self, parent):
        # Date selection
        tk.Label(parent, text="Select Date:").grid(row=0, column=0, padx=5, pady=5)
        self.attendance_date = tk.Entry(parent)
        self.attendance_date.grid(row=0, column=1, padx=5, pady=5)
        self.attendance_date.insert(0, datetime.now().strftime("%Y-%m-%d"))
        
        tk.Button(parent, text="Load Attendance", command=self.load_attendance).grid(row=0, column=2, padx=5, pady=5)
        
        # Attendance table
        columns = ("Employee", "Login Time", "Logout Time", "Hours Worked")
        self.attendance_tree = ttk.Treeview(parent, columns=columns, show="headings", height=20)
        
        for col in columns:
            self.attendance_tree.heading(col, text=col)
            self.attendance_tree.column(col, width=150)
        
        self.attendance_tree.grid(row=1, column=0, columnspan=3, padx=5, pady=5)
    
    def load_attendance(self):
        # API call to get attendance records
        params = {
            "date": self.attendance_date.get()
    }
    
        response = self.api_request("attendance", "GET", params)
    
    # Clear the treeview
        for item in self.attendance_tree.get_children():
            self.attendance_tree.delete(item)
    
    # Add attendance records to treeview
        if response and response.get("success"):
            attendance = response.get("data", [])
        for record in attendance:
            login_time = record.get("timestamp", "")
            logout_time = record.get("logout_time") or "Still logged in"
            
            hours_worked = "N/A"
            if record.get("logout_time"):
                try:
                    login_dt = datetime.strptime(record["timestamp"], "%Y-%m-%dT%H:%M:%S.%fZ")
                    logout_dt = datetime.strptime(record["logout_time"], "%Y-%m-%dT%H:%M:%S.%fZ")
                    hours_worked = str(logout_dt - login_dt)
                except:
                    hours_worked = "N/A"
            
            self.attendance_tree.insert("", "end", values=(
                record.get("employee_name", ""),
                record.get("timestamp", ""),
                logout_time,
                hours_worked
            ))
        else:
            messagebox.showinfo("No Data", "No attendance records found for the selected date")
    
    def logout(self):
        # Record logout time
        if self.current_employee:
            self.api_request("attendance/log", "POST", {
                "employee_id": self.current_employee["id"],
                "action": "logout"
            })
        
        self.auth_token = None
        self.current_employee = None
        self.cart_items = []
        self.show_login_screen()

if __name__ == "__main__":
    root = tk.Tk()
    app = POSSystem(root)
    root.mainloop()