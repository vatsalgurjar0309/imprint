export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type UserRole = 'super_admin' | 'shop_owner' | 'shop_staff' | 'customer'
export type ShopStatus = 'active' | 'suspended' | 'deleted'
export type ShopMemberRole = 'owner' | 'staff'
export type DbOrderStatus =
  | 'new'
  | 'accepted'
  | 'printing'
  | 'ready'
  | 'completed'
  | 'rejected'
  | 'cancelled'
export type DbPaymentStatus = 'unpaid' | 'paid' | 'refunded'
export type DbPriority = 'normal' | 'urgent'
export type DeletionStatus = 'active' | 'scheduled' | 'deleted' | 'failed'

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string
          full_name: string
          email: string | null
          phone_number: string | null
          role: UserRole
          created_at: string
          updated_at: string
        }
        Insert: {
          id: string
          full_name?: string
          email?: string | null
          phone_number?: string | null
          role?: UserRole
          created_at?: string
          updated_at?: string
        }
        Update: {
          full_name?: string
          email?: string | null
          phone_number?: string | null
          role?: UserRole
          updated_at?: string
        }
        Relationships: []
      }
      shops: {
        Row: {
          id: string
          shop_code: string
          name: string
          slug: string
          description: string | null
          address: string
          city: string
          state: string
          pincode: string
          contact_number: string
          operating_hours: string
          logo_url: string | null
          status: ShopStatus
          created_by: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          shop_code?: string
          name: string
          slug: string
          description?: string | null
          address: string
          city: string
          state: string
          pincode: string
          contact_number: string
          operating_hours?: string
          logo_url?: string | null
          status?: ShopStatus
          created_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          name?: string
          slug?: string
          description?: string | null
          address?: string
          city?: string
          state?: string
          pincode?: string
          contact_number?: string
          operating_hours?: string
          logo_url?: string | null
          status?: ShopStatus
          updated_at?: string
        }
        Relationships: []
      }
      shop_members: {
        Row: {
          id: string
          shop_id: string
          user_id: string
          role: ShopMemberRole
          created_at: string
        }
        Insert: {
          id?: string
          shop_id: string
          user_id: string
          role?: ShopMemberRole
          created_at?: string
        }
        Update: {
          role?: ShopMemberRole
        }
        Relationships: []
      }
      shop_settings: {
        Row: {
          shop_id: string
          accepting_orders: boolean
          staple_supported: boolean
          retention_days: 0 | 1 | 3 | 4 | 5 | 7
          immediate_deletion: boolean
          max_file_size_mb: number
          max_files_per_order: number
          storage_quota_mb: number
          notification_preferences: Json
          created_at: string
          updated_at: string
        }
        Insert: {
          shop_id: string
          accepting_orders?: boolean
          staple_supported?: boolean
          retention_days?: 0 | 1 | 3 | 4 | 5 | 7
          immediate_deletion?: boolean
          max_file_size_mb?: number
          max_files_per_order?: number
          storage_quota_mb?: number
          notification_preferences?: Json
          created_at?: string
          updated_at?: string
        }
        Update: {
          accepting_orders?: boolean
          staple_supported?: boolean
          retention_days?: 0 | 1 | 3 | 4 | 5 | 7
          immediate_deletion?: boolean
          max_file_size_mb?: number
          max_files_per_order?: number
          storage_quota_mb?: number
          notification_preferences?: Json
          updated_at?: string
        }
        Relationships: []
      }
      shop_pricing: {
        Row: {
          shop_id: string
          bw_single: number
          bw_double: number
          color_single: number
          color_double: number
          paper_a4: number
          paper_a3: number
          paper_legal: number
          staple_per_copy: number
          service_charge: number
          additional_services: Json
          updated_at: string
        }
        Insert: {
          shop_id: string
          bw_single?: number
          bw_double?: number
          color_single?: number
          color_double?: number
          paper_a4?: number
          paper_a3?: number
          paper_legal?: number
          staple_per_copy?: number
          service_charge?: number
          additional_services?: Json
          updated_at?: string
        }
        Update: {
          bw_single?: number
          bw_double?: number
          color_single?: number
          color_double?: number
          paper_a4?: number
          paper_a3?: number
          paper_legal?: number
          staple_per_copy?: number
          service_charge?: number
          additional_services?: Json
          updated_at?: string
        }
        Relationships: []
      }
      shop_machines: {
        Row: {
          id: string
          shop_id: string
          name: string
          capabilities: Json
          is_active: boolean
          created_at: string
        }
        Insert: {
          id?: string
          shop_id: string
          name: string
          capabilities?: Json
          is_active?: boolean
          created_at?: string
        }
        Update: {
          name?: string
          capabilities?: Json
          is_active?: boolean
        }
        Relationships: []
      }
      customers: {
        Row: {
          id: string
          user_id: string | null
          full_name: string
          phone_number: string
          phone_verified: boolean
          verified_at: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id?: string | null
          full_name: string
          phone_number: string
          phone_verified?: boolean
          verified_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          user_id?: string | null
          full_name?: string
          phone_number?: string
          phone_verified?: boolean
          verified_at?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      orders: {
        Row: {
          id: string
          order_number: string
          shop_id: string
          customer_id: string
          customer_name: string
          customer_phone: string
          total_pages: number
          copies: number
          printing_type: 'bw' | 'color'
          printing_sides: 'single' | 'double'
          paper_size: 'a4' | 'a3' | 'legal'
          page_selection: 'all' | 'custom'
          page_range: string
          selected_pages: number
          collate_pages: boolean
          staple: boolean
          price_breakdown: Json
          estimated_amount: number
          final_amount: number | null
          status: DbOrderStatus
          payment_status: DbPaymentStatus
          priority: DbPriority
          machine_id: string | null
          machine_name: string | null
          rejection_reason: string | null
          created_at: string
          accepted_at: string | null
          completed_at: string | null
          rejected_at: string | null
        }
        Insert: {
          id?: string
          order_number?: string
          shop_id: string
          customer_id: string
          customer_name: string
          customer_phone: string
          total_pages: number
          copies: number
          printing_type: 'bw' | 'color'
          printing_sides: 'single' | 'double'
          paper_size: 'a4' | 'a3' | 'legal'
          page_selection?: 'all' | 'custom'
          page_range?: string
          selected_pages: number
          collate_pages?: boolean
          staple?: boolean
          price_breakdown?: Json
          estimated_amount: number
          final_amount?: number | null
          status?: DbOrderStatus
          payment_status?: DbPaymentStatus
          priority?: DbPriority
          machine_id?: string | null
          machine_name?: string | null
          rejection_reason?: string | null
          created_at?: string
          accepted_at?: string | null
          completed_at?: string | null
          rejected_at?: string | null
        }
        Update: {
          final_amount?: number | null
          status?: DbOrderStatus
          payment_status?: DbPaymentStatus
          priority?: DbPriority
          machine_id?: string | null
          machine_name?: string | null
          rejection_reason?: string | null
          accepted_at?: string | null
          completed_at?: string | null
          rejected_at?: string | null
        }
        Relationships: []
      }
      order_items: {
        Row: {
          id: string
          order_id: string
          shop_id: string
          item_type: string
          description: string
          quantity: number
          unit_price: number
          total_price: number
          metadata: Json
          created_at: string
        }
        Insert: {
          id?: string
          order_id: string
          shop_id: string
          item_type?: string
          description: string
          quantity: number
          unit_price: number
          total_price: number
          metadata?: Json
          created_at?: string
        }
        Update: {
          description?: string
          quantity?: number
          unit_price?: number
          total_price?: number
          metadata?: Json
        }
        Relationships: []
      }
      order_documents: {
        Row: {
          id: string
          order_id: string
          shop_id: string
          storage_path: string
          original_filename: string
          file_size: number
          mime_type: string
          page_count: number
          deletion_scheduled_at: string | null
          deleted_at: string | null
          deletion_status: DeletionStatus
          created_at: string
        }
        Insert: {
          id?: string
          order_id: string
          shop_id: string
          storage_path: string
          original_filename: string
          file_size: number
          mime_type: string
          page_count: number
          deletion_scheduled_at?: string | null
          deleted_at?: string | null
          deletion_status?: DeletionStatus
          created_at?: string
        }
        Update: {
          deletion_scheduled_at?: string | null
          deleted_at?: string | null
          deletion_status?: DeletionStatus
        }
        Relationships: []
      }
      customer_documents: {
        Row: {
          id: string
          customer_id: string
          user_id: string | null
          storage_path: string
          original_filename: string
          file_size: number
          mime_type: string
          page_count: number
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          customer_id: string
          user_id?: string | null
          storage_path: string
          original_filename: string
          file_size: number
          mime_type: string
          page_count: number
          created_at?: string
          updated_at?: string
        }
        Update: {
          original_filename?: string
          updated_at?: string
        }
        Relationships: []
      }
      order_status_history: {
        Row: {
          id: string
          order_id: string
          shop_id: string
          from_status: string | null
          to_status: string
          changed_by: string | null
          note: string | null
          created_at: string
        }
        Insert: {
          id?: string
          order_id: string
          shop_id: string
          from_status?: string | null
          to_status: string
          changed_by?: string | null
          note?: string | null
          created_at?: string
        }
        Update: never
        Relationships: []
      }
      payments: {
        Row: {
          id: string
          order_id: string
          shop_id: string
          amount: number
          method: string
          status: DbPaymentStatus
          paid_at: string | null
          recorded_by: string | null
          created_at: string
        }
        Insert: {
          id?: string
          order_id: string
          shop_id: string
          amount: number
          method?: string
          status?: DbPaymentStatus
          paid_at?: string | null
          recorded_by?: string | null
          created_at?: string
        }
        Update: {
          amount?: number
          method?: string
          status?: DbPaymentStatus
          paid_at?: string | null
          recorded_by?: string | null
        }
        Relationships: []
      }
      notifications: {
        Row: {
          id: string
          recipient_user_id: string | null
          shop_id: string | null
          order_id: string | null
          audience: 'customer' | 'shop_owner' | 'admin'
          channel: 'in_app' | 'sms' | 'whatsapp'
          title: string
          body: string
          read_at: string | null
          delivery_status: 'queued' | 'sent' | 'failed'
          created_at: string
        }
        Insert: {
          id?: string
          recipient_user_id?: string | null
          shop_id?: string | null
          order_id?: string | null
          audience: 'customer' | 'shop_owner' | 'admin'
          channel?: 'in_app' | 'sms' | 'whatsapp'
          title: string
          body: string
          read_at?: string | null
          delivery_status?: 'queued' | 'sent' | 'failed'
          created_at?: string
        }
        Update: {
          read_at?: string | null
          delivery_status?: 'queued' | 'sent' | 'failed'
        }
        Relationships: []
      }
      admin_audit_logs: {
        Row: {
          id: string
          actor_user_id: string
          action: string
          target_type: string
          target_id: string | null
          details: Json
          created_at: string
        }
        Insert: {
          id?: string
          actor_user_id: string
          action: string
          target_type: string
          target_id?: string | null
          details?: Json
          created_at?: string
        }
        Update: never
        Relationships: []
      }
      shop_databases: {
        Row: {
          shop_id: string
          supabase_url: string
          publishable_key: string
          service_role_key_enc: string
          key_last4: string
          is_active: boolean
          last_verified_at: string | null
          last_error: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          shop_id: string
          supabase_url: string
          publishable_key?: string
          service_role_key_enc: string
          key_last4?: string
          is_active?: boolean
          last_verified_at?: string | null
          last_error?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          supabase_url?: string
          publishable_key?: string
          service_role_key_enc?: string
          key_last4?: string
          is_active?: boolean
          last_verified_at?: string | null
          last_error?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      order_routing_index: {
        Row: {
          order_number: string
          shop_id: string
          customer_phone: string
          status: string
          estimated_amount: number
          created_at: string
          updated_at: string
        }
        Insert: {
          order_number: string
          shop_id: string
          customer_phone: string
          status?: string
          estimated_amount?: number
          created_at?: string
          updated_at?: string
        }
        Update: {
          status?: string
          estimated_amount?: number
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: Record<string, never>
    Functions: {
      is_super_admin: {
        Args: Record<string, never>
        Returns: boolean
      }
      is_shop_member: {
        Args: { target_shop_id: string }
        Returns: boolean
      }
      is_shop_owner: {
        Args: { target_shop_id: string }
        Returns: boolean
      }
      current_customer_id: {
        Args: Record<string, never>
        Returns: string
      }
      next_order_number: {
        Args: Record<string, never>
        Returns: string
      }
      get_shop_storage_stats: {
        Args: Record<string, never>
        Returns: {
          db_bytes: number
          storage_bytes: number
          file_count: number
          order_count: number
          customer_count: number
        }[]
      }
    }
    Enums: Record<string, never>
    CompositeTypes: Record<string, never>
  }
}
