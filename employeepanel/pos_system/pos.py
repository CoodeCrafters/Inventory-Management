import tkinter as tk
from tkinter import ttk, messagebox
import requests
import json
from datetime import datetime, timedelta
import bluetooth
import smtplib
import random
import logging
import threading
import time
from ttkthemes import ThemedTk
import sv_ttk

# Set up logging
logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

# Tooltip helper
class ToolTip:
    def __init__(self, widget, text):
        self.widget = widget
        self.text = text
        self.tipwindow = None
        widget.bind("<Enter>", self.show_tip)
        widget.bind("<Leave>", self.hide_tip)
    def show_tip(self, event=None):
        if self.tipwindow or not self.text:
            return
        x, y, _, cy = self.widget.bbox("insert")
        x = x + self.widget.winfo_rootx() + 25
        y = y + cy + self.widget.winfo_rooty() + 25
        self.tipwindow = tw = tk.Toplevel(self.widget)
        tw.wm_overrideredirect(True)
        tw.wm_geometry(f"+{x}+{y}")
        label = tk.Label(tw, text=self.text, justify=tk.LEFT,
                         background="#ffffe0", relief=tk.SOLID, borderwidth=1,
                         font=("tahoma", "10", "normal"))
        label.pack(ipadx=1)
    def hide_tip(self, event=None):
        tw = self.tipwindow
        self.tipwindow = None
        if tw:
            tw.destroy()

class AnimatedLoader(ttk.Frame):
    def __init__(self, parent, size=40):
        super().__init__(parent)
        self.canvas = tk.Canvas(self, width=size, height=size, bg=parent.cget('bg') if 'bg' in parent.keys() else "#f0f0f0", highlightthickness=0)
        self.canvas.pack()
        self.size = size
        self.angle = 0
        self.running = False
        self.arc = None
    def start(self):
        self.running = True
        self.animate()
    def stop(self):
        self.running = False
        self.canvas.delete("all")
    def animate(self):
        if not self.running:
            return
        self.canvas.delete("all")
        x0, y0 = 5, 5
        x1, y1 = self.size-5, self.size-5
        self.arc = self.canvas.create_arc(x0, y0, x1, y1, start=self.angle, extent=270, outline="#4fa4f7", width=4, style=tk.ARC)
        self.angle = (self.angle + 10) % 360
        self.after(30, self.animate)

class POSSystem:
    def __init__(self, root):
        self.root = root
        self.root.title("Premium POS System")
        self.root.geometry("1200x800")
        self.root.minsize(1000, 700)
        try:
            sv_ttk.set_theme("light")
        except Exception:
            style = ttk.Style()
            style.theme_use('arc')
        self.configure_styles()
        self.api_base = "http://127.0.0.1:5000/api/"
        self.auth_token = None
        self.current_employee = None
        self.cart_items = []
        self.login_loader = None
        self.show_login_screen()

    def configure_styles(self):
        style = ttk.Style()
        style.configure('Title.TLabel', font=('Segoe UI', 20, 'bold'))
        style.configure('Subtitle.TLabel', font=('Segoe UI', 14, 'bold'))
        style.configure('Bold.TLabel', font=('Segoe UI', 11, 'bold'))
        style.configure('Success.TLabel', foreground='#28a745')
        style.configure('Danger.TLabel', foreground='#dc3545')
        style.configure('Primary.TButton', font=('Segoe UI', 11, 'bold'))
        style.configure('Treeview', rowheight=28)
        style.configure('Treeview.Heading', font=('Segoe UI', 11, 'bold'))

    def api_request(self, endpoint, method="GET", data=None):
        url = self.api_base + endpoint
        headers = {}
        if self.auth_token:
            headers["Authorization"] = f"Bearer {self.auth_token}"
        try:
            if method == "GET":
                response = requests.get(url, headers=headers, params=data, timeout=10)
            elif method == "POST":
                headers["Content-Type"] = "application/json"
                response = requests.post(url, headers=headers, data=json.dumps(data), timeout=10)
            elif method == "PUT":
                headers["Content-Type"] = "application/json"
                response = requests.put(url, headers=headers, data=json.dumps(data), timeout=10)
            response.raise_for_status()
            return response.json()
        except requests.exceptions.Timeout:
            messagebox.showerror("API Timeout", "The server is taking too long to respond. Please try again.")
        except requests.exceptions.ConnectionError:
            messagebox.showerror("Connection Error", "Cannot connect to the server. Please check your connection.")
        except requests.exceptions.HTTPError as e:
            if response.status_code == 401:
                messagebox.showerror("Authentication Error", "Session expired. Please login again.")
                self.logout()
            else:
                messagebox.showerror("Server Error", f"Server returned error: {response.status_code}")
        except requests.exceptions.RequestException as e:
            messagebox.showerror("Network Error", "A network error occurred. Please check your connection.")
        except json.JSONDecodeError as e:
            messagebox.showerror("Data Error", "Received invalid data from the server.")
        except Exception as e:
            messagebox.showerror("Unexpected Error", f"Unexpected error: {str(e)}")
        return None

    def show_login_screen(self):
        for widget in self.root.winfo_children():
            widget.destroy()
        main_frame = ttk.Frame(self.root, padding="40")
        main_frame.pack(fill=tk.BOTH, expand=True)
        header_frame = ttk.Frame(main_frame)
        header_frame.pack(pady=(0, 30))
        logo_placeholder = ttk.Label(header_frame, text="🏪", font=("Segoe UI", 48))
        logo_placeholder.pack()
        ttk.Label(header_frame, text="Premium POS System", style='Title.TLabel').pack(pady=10)
        ttk.Label(header_frame, text="Employee Login", style='Subtitle.TLabel').pack()
        form_frame = ttk.LabelFrame(main_frame, text="Login Credentials", padding="20")
        form_frame.pack(fill=tk.X, pady=10)
        username_frame = ttk.Frame(form_frame)
        username_frame.pack(fill=tk.X, pady=10)
        ttk.Label(username_frame, text="Username:", width=12, anchor=tk.E).pack(side=tk.LEFT, padx=(0, 10))
        self.username_entry = ttk.Entry(username_frame, width=30)
        self.username_entry.pack(side=tk.LEFT, fill=tk.X, expand=True)
        self.username_entry.focus()
        password_frame = ttk.Frame(form_frame)
        password_frame.pack(fill=tk.X, pady=10)
        ttk.Label(password_frame, text="Password:", width=12, anchor=tk.E).pack(side=tk.LEFT, padx=(0, 10))
        self.password_entry = ttk.Entry(password_frame, width=30, show="•")
        self.password_entry.pack(side=tk.LEFT, fill=tk.X, expand=True)
        button_frame = ttk.Frame(form_frame)
        button_frame.pack(fill=tk.X, pady=20)
        self.login_button = ttk.Button(button_frame, text="Login", command=self.employee_login, style='Primary.TButton')
        self.login_button.pack(side=tk.LEFT)
        self.login_loader = AnimatedLoader(button_frame, size=30)
        self.login_loader.pack(side=tk.LEFT, padx=10)
        self.login_loader.stop()
        ToolTip(self.login_button, "Login with your credentials")
        footer_frame = ttk.Frame(main_frame)
        footer_frame.pack(side=tk.BOTTOM, fill=tk.X, pady=20)
        ttk.Label(footer_frame, text="© 2025 Premium POS System v2.0", foreground="gray").pack()
        self.root.bind('<Return>', lambda e: self.employee_login())

    def employee_login(self):
        username = self.username_entry.get()
        password = self.password_entry.get()
        if not username or not password:
            messagebox.showerror("Input Error", "Please enter both username and password")
            return
        self.login_button.config(state=tk.DISABLED)
        self.login_loader.start()
        def login_thread():
            response = self.api_request("employee/login", "POST", {
                "username": username,
                "password": password
            })
            self.root.after(0, self.handle_login_response, response)
        threading.Thread(target=login_thread, daemon=True).start()

    def handle_login_response(self, response):
        self.login_loader.stop()
        self.login_button.config(state=tk.NORMAL)
        if response and response.get("success"):
            self.auth_token = response.get("token")
            self.current_employee = response.get("employee")
            attendance_response = self.api_request("attendance/log", "POST", {
                "employee_id": self.current_employee["id"],
                "action": "login"
            })
            if not attendance_response or not attendance_response.get("success"):
                messagebox.showwarning("Warning", "Failed to record login time")
            verification_code = str(random.randint(100000, 999999))
            self.send_verification_code(verification_code)
            self.show_verification_screen(verification_code)
        else:
            error_msg = response.get("message", "Invalid username or password") if response else "Login failed"
            messagebox.showerror("Login Failed", error_msg)

    def send_verification_code(self, code):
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
            logger.error(f"Failed to send verification code: {str(e)}")
            messagebox.showwarning("Email Warning", "Could not send verification email. Using code: " + code)

    def show_verification_screen(self, expected_code):
        for widget in self.root.winfo_children():
            widget.destroy()
        main_frame = ttk.Frame(self.root, padding="40")
        main_frame.pack(fill=tk.BOTH, expand=True)
        header_frame = ttk.Frame(main_frame)
        header_frame.pack(pady=(0, 30))
        ttk.Label(header_frame, text="Two-Step Verification", style='Title.TLabel').pack(pady=10)
        ttk.Label(header_frame, text="Enter the verification code sent to your email:").pack()
        form_frame = ttk.LabelFrame(main_frame, text="Verification Code", padding="20")
        form_frame.pack(fill=tk.X, pady=20)
        ttk.Label(form_frame, text="Verification Code:").pack(anchor=tk.W, pady=5)
        code_frame = ttk.Frame(form_frame)
        code_frame.pack(fill=tk.X, pady=10)
        self.verification_entry = ttk.Entry(code_frame, font=("Segoe UI", 14), width=10, justify=tk.CENTER)
        self.verification_entry.pack()
        self.verification_entry.focus()
        button_frame = ttk.Frame(form_frame)
        button_frame.pack(fill=tk.X, pady=10)
        verify_btn = ttk.Button(button_frame, text="Verify", command=lambda: self.verify_code(expected_code), style='Primary.TButton')
        verify_btn.pack()
        ToolTip(verify_btn, "Verify your code")
        footer_frame = ttk.Frame(main_frame)
        footer_frame.pack(side=tk.BOTTOM, fill=tk.X, pady=20)
        ttk.Label(footer_frame, text="© 2025 Premium POS System v2.0", foreground="gray").pack()
        self.root.bind('<Return>', lambda e: self.verify_code(expected_code))

    def verify_code(self, expected_code):
        entered_code = self.verification_entry.get()
        if entered_code == expected_code:
            self.show_main_screen()
        else:
            messagebox.showerror("Verification Failed", "Invalid verification code")

    def show_main_screen(self):
        for widget in self.root.winfo_children():
            widget.destroy()
        header_frame = ttk.Frame(self.root, padding="10 5 10 5")
        header_frame.pack(fill=tk.X)
        ttk.Label(header_frame, text="Premium POS System", style='Title.TLabel').pack(side=tk.LEFT)
        user_info = ttk.Frame(header_frame)
        user_info.pack(side=tk.RIGHT)
        ttk.Label(user_info, text=f"User: {self.current_employee['name']}").pack(anchor=tk.E)
        ttk.Label(user_info, text=f"Role: {self.current_employee['role']}").pack(anchor=tk.E)
        tab_control = ttk.Notebook(self.root)
        sales_tab = ttk.Frame(tab_control, padding="10")
        self.setup_sales_tab(sales_tab)
        tab_control.add(sales_tab, text='🛒 Sales')
        history_tab = ttk.Frame(tab_control, padding="10")
        self.setup_history_tab(history_tab)
        tab_control.add(history_tab, text='📋 Order History')
        attendance_tab = ttk.Frame(tab_control, padding="10")
        self.setup_attendance_tab(attendance_tab)
        tab_control.add(attendance_tab, text='⏱️ Attendance')
        tab_control.pack(expand=1, fill="both", padx=10, pady=(0, 10))
        footer_frame = ttk.Frame(self.root)
        footer_frame.pack(fill=tk.X, pady=10)
        logout_btn = ttk.Button(footer_frame, text="Logout", command=self.logout, style='Primary.TButton')
        logout_btn.pack(side=tk.RIGHT, padx=10)
        ToolTip(logout_btn, "Logout and end session")

    def setup_sales_tab(self, parent):
        paned_window = ttk.PanedWindow(parent, orient=tk.HORIZONTAL)
        paned_window.pack(fill=tk.BOTH, expand=True)
        left_pane = ttk.Frame(paned_window, padding="10")
        paned_window.add(left_pane, weight=1)
        customer_frame = ttk.LabelFrame(left_pane, text="Customer Information", padding="10")
        customer_frame.pack(fill=tk.X, pady=(0, 10))
        ttk.Label(customer_frame, text="Name:").grid(row=0, column=0, sticky="e", padx=5, pady=5)
        self.customer_name = ttk.Entry(customer_frame)
        self.customer_name.grid(row=0, column=1, sticky="ew", padx=5, pady=5)
        ttk.Label(customer_frame, text="Phone:").grid(row=1, column=0, sticky="e", padx=5, pady=5)
        self.customer_phone = ttk.Entry(customer_frame)
        self.customer_phone.grid(row=1, column=1, sticky="ew", padx=5, pady=5)
        ttk.Label(customer_frame, text="Email:").grid(row=2, column=0, sticky="e", padx=5, pady=5)
        self.customer_email = ttk.Entry(customer_frame)
        self.customer_email.grid(row=2, column=1, sticky="ew", padx=5, pady=5)
        customer_frame.columnconfigure(1, weight=1)
        scan_frame = ttk.LabelFrame(left_pane, text="Product Entry", padding="10")
        scan_frame.pack(fill=tk.X, pady=(0, 10))
        ttk.Label(scan_frame, text="Barcode:").grid(row=0, column=0, sticky="e", padx=5, pady=5)
        self.manual_barcode = ttk.Entry(scan_frame)
        self.manual_barcode.grid(row=0, column=1, sticky="ew", padx=5, pady=5)
        self.manual_barcode.bind('<Return>', lambda e: self.add_product_manual())
        add_btn = ttk.Button(scan_frame, text="Add Product", command=self.add_product_manual)
        add_btn.grid(row=0, column=2, padx=5, pady=5)
        ToolTip(add_btn, "Add product by barcode")
        scan_frame.columnconfigure(1, weight=1)
        right_pane = ttk.Frame(paned_window, padding="10")
        paned_window.add(right_pane, weight=1)
        cart_frame = ttk.LabelFrame(right_pane, text="Cart Items", padding="10")
        cart_frame.pack(fill=tk.BOTH, expand=True, pady=(0, 10))
        tree_frame = ttk.Frame(cart_frame)
        tree_frame.pack(fill=tk.BOTH, expand=True)
        columns = ("Product", "Price", "Quantity", "Total")
        self.cart_tree = ttk.Treeview(tree_frame, columns=columns, show="headings", height=12)
        for col in columns:
            self.cart_tree.heading(col, text=col)
            self.cart_tree.column(col, width=100)
        tree_scroll = ttk.Scrollbar(tree_frame, orient=tk.VERTICAL, command=self.cart_tree.yview)
        self.cart_tree.configure(yscrollcommand=tree_scroll.set)
        self.cart_tree.pack(side=tk.LEFT, fill=tk.BOTH, expand=True)
        tree_scroll.pack(side=tk.RIGHT, fill=tk.Y)
        summary_frame = ttk.LabelFrame(right_pane, text="Order Summary", padding="10")
        summary_frame.pack(fill=tk.X)
        ttk.Label(summary_frame, text="Subtotal:", style='Bold.TLabel').grid(row=0, column=0, sticky="e", padx=5, pady=2)
        self.subtotal_var = tk.StringVar(value="$0.00")
        ttk.Label(summary_frame, textvariable=self.subtotal_var).grid(row=0, column=1, sticky="w", padx=5, pady=2)
        ttk.Label(summary_frame, text="Discount:", style='Bold.TLabel').grid(row=1, column=0, sticky="e", padx=5, pady=2)
        discount_frame = ttk.Frame(summary_frame)
        discount_frame.grid(row=1, column=1, sticky="ew", padx=5, pady=2)
        self.discount_entry = ttk.Entry(discount_frame, width=10)
        self.discount_entry.insert(0, "0")
        self.discount_entry.pack(side=tk.LEFT)
        ttk.Label(discount_frame, text="%").pack(side=tk.LEFT, padx=5)
        self.discount_entry.bind('<KeyRelease>', self.update_totals)
        ttk.Label(summary_frame, text="Total:", style='Bold.TLabel').grid(row=2, column=0, sticky="e", padx=5, pady=2)
        self.total_var = tk.StringVar(value="$0.00")
        ttk.Label(summary_frame, textvariable=self.total_var, style='Bold.TLabel').grid(row=2, column=1, sticky="w", padx=5, pady=2)
        ttk.Label(summary_frame, text="Payment Method:", style='Bold.TLabel').grid(row=3, column=0, sticky="e", padx=5, pady=10)
        self.payment_var = tk.StringVar(value="Cash")
        payment_options = ttk.Combobox(summary_frame, textvariable=self.payment_var, 
                                      values=["Cash", "Debit Card", "Credit Card", "UPI"], width=15)
        payment_options.grid(row=3, column=1, sticky="w", padx=5, pady=10)
        summary_frame.columnconfigure(1, weight=1)
        button_frame = ttk.Frame(right_pane)
        button_frame.pack(fill=tk.X, pady=10)
        complete_btn = ttk.Button(button_frame, text="Complete Sale", command=self.complete_sale, style='Primary.TButton')
        complete_btn.pack(side=tk.RIGHT, padx=5)
        ToolTip(complete_btn, "Complete the sale and save order")
        clear_btn = ttk.Button(button_frame, text="Clear Cart", command=self.clear_cart)
        clear_btn.pack(side=tk.RIGHT, padx=5)
        ToolTip(clear_btn, "Clear all items from cart")

    def add_product_manual(self):
        barcode = self.manual_barcode.get().strip()
        if not barcode:
            messagebox.showwarning("Input Error", "Please enter a barcode")
            return
        old_text = self.manual_barcode.get()
        self.manual_barcode.delete(0, tk.END)
        self.manual_barcode.insert(0, "Searching...")
        self.manual_barcode.config(state=tk.DISABLED)
        self.root.update()
        def search_thread():
            response = self.api_request(f"products/barcode/{barcode}", "GET")
            self.root.after(0, self.handle_product_response, response, barcode, old_text)
        threading.Thread(target=search_thread, daemon=True).start()

    def handle_product_response(self, response, barcode, old_text):
        self.manual_barcode.config(state=tk.NORMAL)
        self.manual_barcode.delete(0, tk.END)
        self.manual_barcode.insert(0, old_text)
        if response and response.get("success"):
            product_data = response.get("data", {})
            product_info = {
                "name": product_data.get("name", "Unknown"),
                "price": float(product_data.get("price", 0)),
                "barcode": product_data.get("barcode", barcode),
                "stock": product_data.get("stock", 0),
                "quantity": 1
            }
            for item in self.cart_items:
                if item["barcode"] == product_info["barcode"]:
                    item["quantity"] += 1
                    self.update_cart_display()
                    return
            self.cart_items.append(product_info)
            self.update_cart_display()
            self.manual_barcode.delete(0, tk.END)
        else:
            messagebox.showerror("Error", "Product not found or error fetching product")

    def update_cart_display(self):
        for item in self.cart_tree.get_children():
            self.cart_tree.delete(item)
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
            discount_percent = float(self.discount_entry.get() or 0)
            discount = subtotal * (discount_percent / 100)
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
        processing_window = tk.Toplevel(self.root)
        processing_window.title("Processing")
        processing_window.geometry("300x150")
        processing_window.transient(self.root)
        processing_window.grab_set()
        ttk.Label(processing_window, text="Processing your order...", style='Subtitle.TLabel').pack(pady=20)
        loader = AnimatedLoader(processing_window, size=50)
        loader.pack(pady=10)
        loader.start()
        def process_sale():
            response = self.api_request("orders", "POST", order_data)
            self.root.after(0, self.handle_sale_response, response, processing_window)
        threading.Thread(target=process_sale, daemon=True).start()

    def handle_sale_response(self, response, processing_window):
        processing_window.destroy()
        if response and response.get("success"):
            messagebox.showinfo("Success", "Order completed successfully")
            self.clear_cart()
        else:
            error_msg = response.get("message", "Failed to complete order") if response else "Failed to complete order"
            messagebox.showerror("Error", error_msg)

    def setup_history_tab(self, parent):
        filter_frame = ttk.Frame(parent)
        filter_frame.pack(fill=tk.X, pady=(0, 10))
        ttk.Label(filter_frame, text="Start Date:").grid(row=0, column=0, padx=5, pady=5)
        self.start_date = ttk.Entry(filter_frame, width=12)
        self.start_date.grid(row=0, column=1, padx=5, pady=5)
        self.start_date.insert(0, datetime.now().strftime("%Y-%m-%d"))
        ttk.Label(filter_frame, text="End Date:").grid(row=0, column=2, padx=5, pady=5)
        self.end_date = ttk.Entry(filter_frame, width=12)
        self.end_date.grid(row=0, column=3, padx=5, pady=5)
        self.end_date.insert(0, datetime.now().strftime("%Y-%m-%d"))
        load_btn = ttk.Button(filter_frame, text="Load Orders", command=self.load_order_history)
        load_btn.grid(row=0, column=4, padx=5, pady=5)
        ToolTip(load_btn, "Load orders for selected date range")
        ttk.Button(filter_frame, text="Today", command=lambda: self.set_date_range(0)).grid(row=0, column=5, padx=5, pady=5)
        ttk.Button(filter_frame, text="This Week", command=lambda: self.set_date_range(7)).grid(row=0, column=6, padx=5, pady=5)
        filter_frame.columnconfigure(7, weight=1)
        table_frame = ttk.Frame(parent)
        table_frame.pack(fill=tk.BOTH, expand=True)
        columns = ("Order ID", "Date", "Customer", "Total", "Payment Method")
        self.history_tree = ttk.Treeview(table_frame, columns=columns, show="headings", height=20)
        for col in columns:
            self.history_tree.heading(col, text=col)
            self.history_tree.column(col, width=120)
        tree_scroll = ttk.Scrollbar(table_frame, orient=tk.VERTICAL, command=self.history_tree.yview)
        self.history_tree.configure(yscrollcommand=tree_scroll.set)
        self.history_tree.pack(side=tk.LEFT, fill=tk.BOTH, expand=True)
        tree_scroll.pack(side=tk.RIGHT, fill=tk.Y)

    def set_date_range(self, days_back):
        end_date = datetime.now()
        start_date = end_date if days_back == 0 else end_date - timedelta(days=days_back)
        self.start_date.delete(0, tk.END)
        self.start_date.insert(0, start_date.strftime("%Y-%m-%d"))
        self.end_date.delete(0, tk.END)
        self.end_date.insert(0, end_date.strftime("%Y-%m-%d"))
        self.load_order_history()

    def load_order_history(self):
        for item in self.history_tree.get_children():
            self.history_tree.delete(item)
        loading_id = self.history_tree.insert("", "end", values=("Loading...", "", "", "", ""))
        def load_history():
            params = {
                "employee_id": self.current_employee["id"],
                "start_date": self.start_date.get(),
                "end_date": self.end_date.get()
            }
            response = self.api_request("orders", "GET", params)
            self.root.after(0, self.handle_history_response, response, loading_id)
        threading.Thread(target=load_history, daemon=True).start()

    def handle_history_response(self, response, loading_id):
        self.history_tree.delete(loading_id)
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
        filter_frame = ttk.Frame(parent)
        filter_frame.pack(fill=tk.X, pady=(0, 10))
        ttk.Label(filter_frame, text="Select Date:").grid(row=0, column=0, padx=5, pady=5)
        self.attendance_date = ttk.Entry(filter_frame, width=12)
        self.attendance_date.grid(row=0, column=1, padx=5, pady=5)
        self.attendance_date.insert(0, datetime.now().strftime("%Y-%m-%d"))
        load_btn = ttk.Button(filter_frame, text="Load Attendance", command=self.load_attendance)
        load_btn.grid(row=0, column=2, padx=5, pady=5)
        ToolTip(load_btn, "Load attendance for selected date")
        ttk.Button(filter_frame, text="Today", command=lambda: self.set_attendance_date(0)).grid(row=0, column=3, padx=5, pady=5)
        ttk.Button(filter_frame, text="This Week", command=lambda: self.set_attendance_date(7)).grid(row=0, column=4, padx=5, pady=5)
        filter_frame.columnconfigure(5, weight=1)
        table_frame = ttk.Frame(parent)
        table_frame.pack(fill=tk.BOTH, expand=True)
        columns = ("Employee", "Login Time", "Logout Time", "Hours Worked")
        self.attendance_tree = ttk.Treeview(table_frame, columns=columns, show="headings", height=20)
        for col in columns:
            self.attendance_tree.heading(col, text=col)
            self.attendance_tree.column(col, width=150)
        tree_scroll = ttk.Scrollbar(table_frame, orient=tk.VERTICAL, command=self.attendance_tree.yview)
        self.attendance_tree.configure(yscrollcommand=tree_scroll.set)
        self.attendance_tree.pack(side=tk.LEFT, fill=tk.BOTH, expand=True)
        tree_scroll.pack(side=tk.RIGHT, fill=tk.Y)

    def set_attendance_date(self, days_back):
        date = datetime.now() if days_back == 0 else datetime.now() - timedelta(days=days_back)
        self.attendance_date.delete(0, tk.END)
        self.attendance_date.insert(0, date.strftime("%Y-%m-%d"))
        self.load_attendance()

    def load_attendance(self):
        for item in self.attendance_tree.get_children():
            self.attendance_tree.delete(item)
        loading_id = self.attendance_tree.insert("", "end", values=("Loading...", "", "", ""))
        def load_attendance_data():
            params = {
                "date": self.attendance_date.get()
            }
            response = self.api_request("attendance", "GET", params)
            self.root.after(0, self.handle_attendance_response, response, loading_id)
        threading.Thread(target=load_attendance_data, daemon=True).start()

    def handle_attendance_response(self, response, loading_id):
        self.attendance_tree.delete(loading_id)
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
                        hours = (logout_dt - login_dt).total_seconds() / 3600
                        hours_worked = f"{hours:.2f} hours"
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
    root = ThemedTk(theme="arc")
    app = POSSystem(root)
    root.mainloop()