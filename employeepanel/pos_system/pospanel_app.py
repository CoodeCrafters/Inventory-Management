import tkinter as tk
from tkinter import ttk, messagebox
import requests
import json
from datetime import datetime
import bluetooth
import smtplib
import random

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
        """Generic API request function"""
        url = self.api_base + endpoint
        headers = {}
        
        if self.auth_token:
            headers["Authorization"] = f"Bearer {self.auth_token}"
        
        try:
            if method == "GET":
                response = requests.get(url, headers=headers, params=data)
            elif method == "POST":
                headers["Content-Type"] = "application/json"
                response = requests.post(url, headers=headers, data=json.dumps(data))
            elif method == "PUT":
                headers["Content-Type"] = "application/json"
                response = requests.put(url, headers=headers, data=json.dumps(data))
            
            return response.json()
        except Exception as e:
            messagebox.showerror("API Error", f"Failed to connect to server: {str(e)}")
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
        
        # API call to authenticate employee
        response = self.api_request("employee/login", "POST", {
            "username": username,
            "password": password
        })
        
        if response and response.get("success"):
            self.auth_token = response.get("token")
            self.current_employee = response.get("employee")
            
            # Record login time
            self.api_request("attendance/log", "POST", {
                "employee_id": self.current_employee["id"],
                "action": "login"
            })
            
            # Send verification code
            verification_code = str(random.randint(100000, 999999))
            self.send_verification_code(verification_code)
            
            self.show_verification_screen(verification_code)
        else:
            messagebox.showerror("Login Failed", "Invalid username or password")
    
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
        except Exception as e:
            messagebox.showerror("Email Error", f"Failed to send verification code: {str(e)}")
    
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
        except:
            return ["No Bluetooth devices found"]
    
    def add_product_manual(self, event=None):
        barcode = self.manual_barcode.get()
        if barcode:
            # API call to get product details
            product = self.api_request(f"products/{barcode}")
            
            if product:
                # Check if product already in cart
                for item in self.cart_items:
                    if item["barcode"] == barcode:
                        item["quantity"] += 1
                        self.update_cart_display()
                        self.manual_barcode.delete(0, tk.END)
                        return
                
                # Add new product to cart
                self.cart_items.append({
                    "barcode": barcode,
                    "name": product["name"],
                    "price": product["price"],
                    "quantity": 1
                })
                self.update_cart_display()
                self.manual_barcode.delete(0, tk.END)
            else:
                messagebox.showerror("Error", "Product not found in database")
    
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
            messagebox.showerror("Error", "Failed to complete order")
    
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
        
        orders = self.api_request("orders", "GET", params)
        
        # Clear the treeview
        for item in self.history_tree.get_children():
            self.history_tree.delete(item)
        
        # Add orders to treeview
        if orders:
            for order in orders:
                self.history_tree.insert("", "end", values=(
                    order["id"],
                    order["order_date"],
                    order["customer_name"],
                    f"${order['total']:.2f}",
                    order["payment_method"]
                ))
    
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
        
        attendance = self.api_request("attendance", "GET", params)
        
        # Clear the treeview
        for item in self.attendance_tree.get_children():
            self.attendance_tree.delete(item)
        
        # Add attendance records to treeview
        if attendance:
            for record in attendance:
                login_time = datetime.strptime(record["login_time"], "%Y-%m-%d %H:%M:%S")
                logout_time = datetime.strptime(record["logout_time"], "%Y-%m-%d %H:%M:%S") if record["logout_time"] else None
                
                hours_worked = "N/A"
                if logout_time:
                    hours_worked = str(logout_time - login_time)
                
                self.attendance_tree.insert("", "end", values=(
                    record["employee_name"],
                    record["login_time"],
                    record["logout_time"] or "Still logged in",
                    hours_worked
                ))
    
    def logout(self):
        # Record logout time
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