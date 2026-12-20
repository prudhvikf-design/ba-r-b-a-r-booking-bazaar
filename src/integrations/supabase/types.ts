export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      admin_approval_requests: {
        Row: {
          decision: string
          documents: NonNullable<Json>
          id: string
          owner_id: string
          reviewed_at: string | null
          reviewed_by: string | null
          reviewer_notes: string | null
          salon_id: string
          submitted_at: string
        }
        ComputedFields: never
        Insert: {
          decision?: string
          documents?: NonNullable<Json>
          id?: string
          owner_id: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          reviewer_notes?: string | null
          salon_id: string
          submitted_at?: string
        }
        Update: {
          decision?: string
          documents?: NonNullable<Json>
          id?: string
          owner_id?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          reviewer_notes?: string | null
          salon_id?: string
          submitted_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "admin_approval_requests_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "admin_approval_requests_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "admin_approval_requests_salon_id_fkey"
            columns: ["salon_id"]
            isOneToOne: false
            referencedRelation: "salons"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          entity_id: string | null
          entity_type: string
          id: number
          metadata: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type: string
          id?: never
          metadata?: NonNullable<Json>
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type?: string
          id?: never
          metadata?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      bookings: {
        Row: {
          booking_code: string | null
          cancel_reason: string | null
          cancelled_by: string | null
          created_at: string
          customer_id: string
          discount_paise: number
          duration_min: number
          end_at: string
          finish_by: string | null
          id: string
          list_price_paise: number | null
          notes: string | null
          offer_id: string | null
          payment_method: Database["public"]["Enums"]["payment_method"]
          price_paise: number
          salon_id: string
          service_id: string
          service_name: string
          staff_id: string
          start_at: string
          status: Database["public"]["Enums"]["booking_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          booking_code?: string | null
          cancel_reason?: string | null
          cancelled_by?: string | null
          created_at?: string
          customer_id: string
          discount_paise?: number
          duration_min: number
          end_at: string
          finish_by?: string | null
          id?: string
          list_price_paise?: number | null
          notes?: string | null
          offer_id?: string | null
          payment_method?: Database["public"]["Enums"]["payment_method"]
          price_paise: number
          salon_id: string
          service_id: string
          service_name: string
          staff_id: string
          start_at: string
          status?: Database["public"]["Enums"]["booking_status"]
          updated_at?: string
        }
        Update: {
          booking_code?: string | null
          cancel_reason?: string | null
          cancelled_by?: string | null
          created_at?: string
          customer_id?: string
          discount_paise?: number
          duration_min?: number
          end_at?: string
          finish_by?: string | null
          id?: string
          list_price_paise?: number | null
          notes?: string | null
          offer_id?: string | null
          payment_method?: Database["public"]["Enums"]["payment_method"]
          price_paise?: number
          salon_id?: string
          service_id?: string
          service_name?: string
          staff_id?: string
          start_at?: string
          status?: Database["public"]["Enums"]["booking_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bookings_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_offer_id_fkey"
            columns: ["offer_id"]
            isOneToOne: false
            referencedRelation: "offers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_salon_id_fkey"
            columns: ["salon_id"]
            isOneToOne: false
            referencedRelation: "salons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_details: {
        Row: {
          created_at: string
          email: string | null
          terms_accepted_at: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          terms_accepted_at?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          email?: string | null
          terms_accepted_at?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_details_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_reports: {
        Row: {
          completed_services: number
          details: NonNullable<Json>
          generated_at: string
          highest_booking_salon_id: string | null
          id: string
          most_visited_salon_id: string | null
          popular_service_id: string | null
          report_date: string
          revenue_paise: number
          total_bookings: number
          total_customers: number
          total_logins: number
          total_salon_visits: number
        }
        ComputedFields: never
        Insert: {
          completed_services?: number
          details?: NonNullable<Json>
          generated_at?: string
          highest_booking_salon_id?: string | null
          id?: string
          most_visited_salon_id?: string | null
          popular_service_id?: string | null
          report_date: string
          revenue_paise?: number
          total_bookings?: number
          total_customers?: number
          total_logins?: number
          total_salon_visits?: number
        }
        Update: {
          completed_services?: number
          details?: NonNullable<Json>
          generated_at?: string
          highest_booking_salon_id?: string | null
          id?: string
          most_visited_salon_id?: string | null
          popular_service_id?: string | null
          report_date?: string
          revenue_paise?: number
          total_bookings?: number
          total_customers?: number
          total_logins?: number
          total_salon_visits?: number
        }
        Relationships: [
          {
            foreignKeyName: "daily_reports_highest_booking_salon_id_fkey"
            columns: ["highest_booking_salon_id"]
            isOneToOne: false
            referencedRelation: "salons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "daily_reports_most_visited_salon_id_fkey"
            columns: ["most_visited_salon_id"]
            isOneToOne: false
            referencedRelation: "salons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "daily_reports_popular_service_id_fkey"
            columns: ["popular_service_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string | null
          created_at: string
          id: number
          link: string | null
          read_at: string | null
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          created_at?: string
          id?: never
          link?: string | null
          read_at?: string | null
          title: string
          user_id: string
        }
        Update: {
          body?: string | null
          created_at?: string
          id?: never
          link?: string | null
          read_at?: string | null
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      offers: {
        Row: {
          created_at: string
          description: string | null
          discount_paise: number | null
          discount_percent: number | null
          ends_at: string
          id: string
          promotional_price_paise: number | null
          salon_id: string
          service_id: string | null
          starts_at: string
          status: Database["public"]["Enums"]["offer_status"]
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          discount_paise?: number | null
          discount_percent?: number | null
          ends_at: string
          id?: string
          promotional_price_paise?: number | null
          salon_id: string
          service_id?: string | null
          starts_at: string
          status?: Database["public"]["Enums"]["offer_status"]
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          discount_paise?: number | null
          discount_percent?: number | null
          ends_at?: string
          id?: string
          promotional_price_paise?: number | null
          salon_id?: string
          service_id?: string | null
          starts_at?: string
          status?: Database["public"]["Enums"]["offer_status"]
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "offers_salon_id_fkey"
            columns: ["salon_id"]
            isOneToOne: false
            referencedRelation: "salons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "offers_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id"]
          },
        ]
      }
      payments: {
        Row: {
          amount_paise: number
          booking_id: string
          created_at: string
          customer_id: string
          id: string
          method: Database["public"]["Enums"]["payment_method"]
          paid_at: string | null
          provider: string | null
          provider_reference: string | null
          refunded_at: string | null
          salon_id: string
          status: Database["public"]["Enums"]["payment_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_paise: number
          booking_id: string
          created_at?: string
          customer_id: string
          id?: string
          method: Database["public"]["Enums"]["payment_method"]
          paid_at?: string | null
          provider?: string | null
          provider_reference?: string | null
          refunded_at?: string | null
          salon_id: string
          status?: Database["public"]["Enums"]["payment_status"]
          updated_at?: string
        }
        Update: {
          amount_paise?: number
          booking_id?: string
          created_at?: string
          customer_id?: string
          id?: string
          method?: Database["public"]["Enums"]["payment_method"]
          paid_at?: string | null
          provider?: string | null
          provider_reference?: string | null
          refunded_at?: string | null
          salon_id?: string
          status?: Database["public"]["Enums"]["payment_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payments_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: true
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_salon_id_fkey"
            columns: ["salon_id"]
            isOneToOne: false
            referencedRelation: "salons"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_settings: {
        Row: {
          key: string
          updated_at: string
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          value: NonNullable<Json>
        }
        Update: {
          key?: string
          updated_at?: string
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      profiles: {
        Row: {
          city: string | null
          created_at: string
          full_name: string
          id: string
          phone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          city?: string | null
          created_at?: string
          full_name?: string
          id: string
          phone?: string | null
          updated_at?: string
        }
        Update: {
          city?: string | null
          created_at?: string
          full_name?: string
          id?: string
          phone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      reviews: {
        Row: {
          body: string | null
          booking_id: string
          created_at: string
          customer_id: string
          id: string
          is_published: boolean
          photo_urls: string[]
          rating: number
          rating_scale: Database["public"]["Enums"]["review_rating_scale"]
          salon_id: string
          staff_id: string
          video_urls: string[]
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          booking_id: string
          created_at?: string
          customer_id: string
          id?: string
          is_published?: boolean
          photo_urls?: string[]
          rating: number
          rating_scale?: Database["public"]["Enums"]["review_rating_scale"]
          salon_id: string
          staff_id: string
          video_urls?: string[]
        }
        Update: {
          body?: string | null
          booking_id?: string
          created_at?: string
          customer_id?: string
          id?: string
          is_published?: boolean
          photo_urls?: string[]
          rating?: number
          rating_scale?: Database["public"]["Enums"]["review_rating_scale"]
          salon_id?: string
          staff_id?: string
          video_urls?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "reviews_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: true
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reviews_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reviews_salon_id_fkey"
            columns: ["salon_id"]
            isOneToOne: false
            referencedRelation: "salons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reviews_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
        ]
      }
      salon_costs: {
        Row: {
          amount_paise: number
          category: string
          cost_date: string
          created_at: string
          created_by: string | null
          description: string
          id: string
          salon_id: string
        }
        ComputedFields: never
        Insert: {
          amount_paise: number
          category?: string
          cost_date: string
          created_at?: string
          created_by?: string | null
          description: string
          id?: string
          salon_id: string
        }
        Update: {
          amount_paise?: number
          category?: string
          cost_date?: string
          created_at?: string
          created_by?: string | null
          description?: string
          id?: string
          salon_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "salon_costs_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "salon_costs_salon_id_fkey"
            columns: ["salon_id"]
            isOneToOne: false
            referencedRelation: "salons"
            referencedColumns: ["id"]
          },
        ]
      }
      salon_events: {
        Row: {
          city: string | null
          created_at: string
          event: string
          id: number
          salon_id: string | null
          service_category: string | null
        }
        ComputedFields: never
        Insert: {
          city?: string | null
          created_at?: string
          event: string
          id?: never
          salon_id?: string | null
          service_category?: string | null
        }
        Update: {
          city?: string | null
          created_at?: string
          event?: string
          id?: never
          salon_id?: string | null
          service_category?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "salon_events_salon_id_fkey"
            columns: ["salon_id"]
            isOneToOne: false
            referencedRelation: "salons"
            referencedColumns: ["id"]
          },
        ]
      }
      salon_hours: {
        Row: {
          close_time: string
          is_closed: boolean
          open_time: string
          salon_id: string
          weekday: number
        }
        ComputedFields: never
        Insert: {
          close_time?: string
          is_closed?: boolean
          open_time?: string
          salon_id: string
          weekday: number
        }
        Update: {
          close_time?: string
          is_closed?: boolean
          open_time?: string
          salon_id?: string
          weekday?: number
        }
        Relationships: [
          {
            foreignKeyName: "salon_hours_salon_id_fkey"
            columns: ["salon_id"]
            isOneToOne: false
            referencedRelation: "salons"
            referencedColumns: ["id"]
          },
        ]
      }
      salon_prospects: {
        Row: {
          address_line: string | null
          area: string | null
          city: string | null
          created_at: string
          created_by: string | null
          id: string
          maps_url: string | null
          name: string
          notes: string | null
          phone: string | null
          salon_id: string | null
          source: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address_line?: string | null
          area?: string | null
          city?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          maps_url?: string | null
          name: string
          notes?: string | null
          phone?: string | null
          salon_id?: string | null
          source?: string
          status?: string
          updated_at?: string
        }
        Update: {
          address_line?: string | null
          area?: string | null
          city?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          maps_url?: string | null
          name?: string
          notes?: string | null
          phone?: string | null
          salon_id?: string | null
          source?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "salon_prospects_salon_id_fkey"
            columns: ["salon_id"]
            isOneToOne: false
            referencedRelation: "salons"
            referencedColumns: ["id"]
          },
        ]
      }
      salons: {
        Row: {
          address_line: string
          amenities: string[]
          area: string
          city: string
          country: string
          cover_image: string | null
          created_at: string
          description: string | null
          gender: Database["public"]["Enums"]["salon_gender"]
          id: string
          is_demo: boolean
          latitude: number | null
          logo_url: string | null
          longitude: number | null
          name: string
          owner_id: string | null
          phone: string | null
          photo_urls: string[]
          pincode: string | null
          rating: number | null
          review_count: number
          slug: string
          state: string | null
          status: Database["public"]["Enums"]["salon_status"]
          tagline: string | null
          updated_at: string
          upi_id: string | null
        }
        ComputedFields: never
        Insert: {
          address_line: string
          amenities?: string[]
          area: string
          city: string
          country?: string
          cover_image?: string | null
          created_at?: string
          description?: string | null
          gender?: Database["public"]["Enums"]["salon_gender"]
          id?: string
          is_demo?: boolean
          latitude?: number | null
          logo_url?: string | null
          longitude?: number | null
          name: string
          owner_id?: string | null
          phone?: string | null
          photo_urls?: string[]
          pincode?: string | null
          rating?: number | null
          review_count?: number
          slug: string
          state?: string | null
          status?: Database["public"]["Enums"]["salon_status"]
          tagline?: string | null
          updated_at?: string
          upi_id?: string | null
        }
        Update: {
          address_line?: string
          amenities?: string[]
          area?: string
          city?: string
          country?: string
          cover_image?: string | null
          created_at?: string
          description?: string | null
          gender?: Database["public"]["Enums"]["salon_gender"]
          id?: string
          is_demo?: boolean
          latitude?: number | null
          logo_url?: string | null
          longitude?: number | null
          name?: string
          owner_id?: string | null
          phone?: string | null
          photo_urls?: string[]
          pincode?: string | null
          rating?: number | null
          review_count?: number
          slug?: string
          state?: string | null
          status?: Database["public"]["Enums"]["salon_status"]
          tagline?: string | null
          updated_at?: string
          upi_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "salons_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      service_categories: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          name: string
          salon_id: string | null
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name: string
          salon_id?: string | null
          sort_order?: number
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name?: string
          salon_id?: string | null
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "service_categories_salon_id_fkey"
            columns: ["salon_id"]
            isOneToOne: false
            referencedRelation: "salons"
            referencedColumns: ["id"]
          },
        ]
      }
      services: {
        Row: {
          category: string
          created_at: string
          description: string | null
          duration_min: number
          id: string
          is_active: boolean
          name: string
          price_paise: number
          salon_id: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          created_at?: string
          description?: string | null
          duration_min: number
          id?: string
          is_active?: boolean
          name: string
          price_paise: number
          salon_id: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          category?: string
          created_at?: string
          description?: string | null
          duration_min?: number
          id?: string
          is_active?: boolean
          name?: string
          price_paise?: number
          salon_id?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "services_salon_id_fkey"
            columns: ["salon_id"]
            isOneToOne: false
            referencedRelation: "salons"
            referencedColumns: ["id"]
          },
        ]
      }
      staff: {
        Row: {
          avatar_url: string | null
          bio: string | null
          created_at: string
          id: string
          is_active: boolean
          name: string
          phone: string | null
          portfolio_urls: string[]
          salon_id: string
          specialties: string[]
          staff_code: string | null
          title: string | null
          updated_at: string
          working_days: number[]
          years_experience: number | null
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          bio?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          phone?: string | null
          portfolio_urls?: string[]
          salon_id: string
          specialties?: string[]
          staff_code?: string | null
          title?: string | null
          updated_at?: string
          working_days?: number[]
          years_experience?: number | null
        }
        Update: {
          avatar_url?: string | null
          bio?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          phone?: string | null
          portfolio_urls?: string[]
          salon_id?: string
          specialties?: string[]
          staff_code?: string | null
          title?: string | null
          updated_at?: string
          working_days?: number[]
          years_experience?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "staff_salon_id_fkey"
            columns: ["salon_id"]
            isOneToOne: false
            referencedRelation: "salons"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_leave: {
        Row: {
          created_at: string
          leave_date: string
          reason: string | null
          staff_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          leave_date: string
          reason?: string | null
          staff_id: string
        }
        Update: {
          created_at?: string
          leave_date?: string
          reason?: string | null
          staff_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "staff_leave_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_services: {
        Row: {
          created_at: string
          service_id: string
          staff_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          service_id: string
          staff_id: string
        }
        Update: {
          created_at?: string
          service_id?: string
          staff_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "staff_services_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "staff_services_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
        ]
      }
      tips: {
        Row: {
          amount_paise: number
          booking_id: string
          created_at: string
          customer_id: string
          id: string
          paid_at: string | null
          payment_status: Database["public"]["Enums"]["payment_status"]
          salon_id: string
          staff_id: string
        }
        ComputedFields: never
        Insert: {
          amount_paise: number
          booking_id: string
          created_at?: string
          customer_id: string
          id?: string
          paid_at?: string | null
          payment_status?: Database["public"]["Enums"]["payment_status"]
          salon_id: string
          staff_id: string
        }
        Update: {
          amount_paise?: number
          booking_id?: string
          created_at?: string
          customer_id?: string
          id?: string
          paid_at?: string | null
          payment_status?: Database["public"]["Enums"]["payment_status"]
          salon_id?: string
          staff_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tips_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tips_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tips_salon_id_fkey"
            columns: ["salon_id"]
            isOneToOne: false
            referencedRelation: "salons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tips_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      _resolve_booking_slot: {
        Args: {
          _exclude_booking: string
          _salon_id: string
          _service_id: string
          _staff_id: string
          _start_at: string
        }
        Returns: {
          duration_min: number
          end_at: string
          price_paise: number
          service_name: string
          staff_id: string
        }[]
      }
      add_tip: {
        Args: { _amount_paise: number; _booking_id: string }
        Returns: string
      }
      admin_activity: {
        Args: { _from: string; _to: string }
        Returns: {
          day: string
          logins: number
          registrations: number
          salon_views: number
          searches: number
        }[]
      }
      admin_approval_queue: {
        Args: Record<PropertyKey, never>
        Returns: {
          address: string
          city: string
          decision: string
          documents: Json
          owner_id: string
          owner_name: string
          owner_phone: string
          request_id: string
          reviewed_at: string
          reviewer_notes: string
          salon_id: string
          salon_name: string
          salon_phone: string
          salon_slug: string
          salon_status: Database["public"]["Enums"]["salon_status"]
          services: number
          staff: number
          submitted_at: string
        }[]
      }
      admin_generate_daily_report: {
        Args: { _day: string }
        Returns: undefined
      }
      admin_list_customers: {
        Args: Record<PropertyKey, never>
        Returns: {
          account_status: string
          bookings: Json
          email: string
          full_name: string
          id: string
          phone: string
          registered_at: string
          roles: Database["public"]["Enums"]["app_role"][]
        }[]
      }
      admin_list_users: {
        Args: Record<PropertyKey, never>
        Returns: {
          booking_count: number
          city: string
          created_at: string
          email: string
          full_name: string
          id: string
          phone: string
          roles: Database["public"]["Enums"]["app_role"][]
        }[]
      }
      admin_overview: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_review_salon: {
        Args: { _approve: boolean; _notes?: string; _salon_id: string }
        Returns: undefined
      }
      admin_set_review_published: {
        Args: { _published: boolean; _review_id: string }
        Returns: undefined
      }
      admin_set_role: {
        Args: {
          _grant: boolean
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: undefined
      }
      best_offer_price: {
        Args: {
          _at: string
          _price: number
          _salon_id: string
          _service_id: string
        }
        Returns: {
          final_price: number
          offer_id: string
        }[]
      }
      cancel_booking: {
        Args: { _booking_id: string; _reason?: string }
        Returns: undefined
      }
      complete_customer_registration: {
        Args: { _email: string; _full_name: string; _terms_accepted: boolean }
        Returns: undefined
      }
      create_booking: {
        Args: {
          _finish_by?: string
          _notes?: string
          _payment_method?: Database["public"]["Enums"]["payment_method"]
          _salon_id: string
          _service_id: string
          _staff_id: string
          _start_at: string
        }
        Returns: string
      }
      create_review: {
        Args: {
          _booking_id: string
          _photo_urls?: string[]
          _rating: number
          _scale?: Database["public"]["Enums"]["review_rating_scale"]
          _text?: string
          _video_url?: string
        }
        Returns: string
      }
      generate_daily_report: { Args: { _day?: string }; Returns: undefined }
      get_available_slots: {
        Args: {
          _date: string
          _salon_id: string
          _service_id: string
          _staff_id: string
        }
        Returns: string[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_customer_of_my_salon: {
        Args: { _customer_id: string }
        Returns: boolean
      }
      mark_payment_received: {
        Args: { _booking_id: string }
        Returns: undefined
      }
      mark_tip_received: { Args: { _tip_id: string }; Returns: undefined }
      nearby_salons: {
        Args: { _lat: number; _lng: number; _radius_km?: number }
        Returns: {
          distance_km: number
          salon_id: string
        }[]
      }
      nearby_salons_within: {
        Args: { _lat: number; _lng: number; _radius_km?: number }
        Returns: {
          distance_km: number
          salon_id: string
        }[]
      }
      notify: {
        Args: { _body: string; _link: string; _title: string; _user: string }
        Returns: undefined
      }
      owner_reassign_booking: {
        Args: { _booking_id: string; _staff_id: string }
        Returns: undefined
      }
      owner_submit_documents: {
        Args: { _paths: string[]; _salon_id: string }
        Returns: undefined
      }
      owns_salon: { Args: { _salon_id: string }; Returns: boolean }
      refresh_salon_rating: { Args: { _salon_id: string }; Returns: undefined }
      register_salon: {
        Args: {
          _address_line: string
          _area: string
          _city: string
          _description?: string
          _gender?: Database["public"]["Enums"]["salon_gender"]
          _name: string
          _phone?: string
          _pincode?: string
        }
        Returns: string
      }
      reschedule_booking: {
        Args: { _booking_id: string; _staff_id?: string; _start_at: string }
        Returns: undefined
      }
      salon_leads: {
        Args: { _from: string; _salon_id: string; _to: string }
        Returns: Json
      }
      salon_visible: { Args: { _salon_id: string }; Returns: boolean }
      set_booking_status: {
        Args: {
          _booking_id: string
          _status: Database["public"]["Enums"]["booking_status"]
        }
        Returns: undefined
      }
      staff_works: {
        Args: { _day: string; _staff_id: string }
        Returns: boolean
      }
      top_masters: {
        Args: { _city?: string; _limit?: number }
        Returns: {
          area: string
          avatar_url: string
          city: string
          name: string
          rating: number
          reviews: number
          salon_name: string
          salon_slug: string
          staff_id: string
          title: string
          years_experience: number
        }[]
      }
      track_salon_event: {
        Args: {
          _city?: string
          _event: string
          _salon_id?: string
          _service_category?: string
        }
        Returns: undefined
      }
    }
    Enums: {
      app_role: "admin" | "salon_owner" | "customer"
      booking_status:
        | "pending"
        | "confirmed"
        | "completed"
        | "cancelled"
        | "no_show"
      offer_status: "draft" | "active" | "expired" | "disabled"
      payment_method: "online" | "pay_at_salon" | "cash" | "upi"
      payment_status: "pending" | "paid" | "failed" | "refunded"
      review_rating_scale: "five" | "ten"
      salon_gender: "unisex" | "men" | "women"
      salon_status: "pending" | "active" | "suspended"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "salon_owner", "customer"],
      booking_status: [
        "pending",
        "confirmed",
        "completed",
        "cancelled",
        "no_show",
      ],
      offer_status: ["draft", "active", "expired", "disabled"],
      payment_method: ["online", "pay_at_salon", "cash", "upi"],
      payment_status: ["pending", "paid", "failed", "refunded"],
      review_rating_scale: ["five", "ten"],
      salon_gender: ["unisex", "men", "women"],
      salon_status: ["pending", "active", "suspended"],
    },
  },
} as const

