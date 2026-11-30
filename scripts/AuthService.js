import { supabase } from '../user/src/services/supabaseClient.js'; 
import { createServiceRoleSupabaseClient } from '../services/supabaseClient.js';

export class AuthService {
    //staff login via staff_id
    static async staffLogin(staffId) {
        const { data: staff, error } = await supabase
            .from('staffs')
            .select('*')
            .eq('staff_id', staffId)
            .single();

        if (error || !staff) {
            throw new Error('Staff ID not found or invalid.');
        }

        return { user: staff, isStaff: true };
    }

    static async updateStaffProfile(staffId, phoneNumber) {
        const client = createServiceRoleSupabaseClient();
        const { data: staff, error } = await client
            .from('staffs')
            .update({ mobile_number: phoneNumber })
            .eq('id', staffId)
            .select('id, full_name, staff_id, email, mobile_number')
            .maybeSingle();

        if (error) throw new Error(error.message);
        if (!staff) {
            const notFoundError = new Error('Staff profile was not found.');
            notFoundError.statusCode = 404;
            throw notFoundError;
        }

        return staff;
    }

    // Guest login is limited to accounts that have already been registered.
    static async loginGuest(emailAddress) {
        const client = createServiceRoleSupabaseClient();
        const { data: guest, error } = await client
            .from('guests')
            .select('id, full_name, email, mobile_number')
            .ilike('email', emailAddress)
            .maybeSingle();

        if (error) throw new Error(error.message);
        if (guest) return { user: guest, isStaff: false };

        const notFoundError = new Error('No account found for this email address. Please sign up first.');
        notFoundError.statusCode = 404;
        throw notFoundError;
    }

    static async signupGuest(fullName, phoneNumber, emailAddress) {
        const client = createServiceRoleSupabaseClient();
        const { data: guest, error } = await client
            .from('guests')
            .insert([{ full_name: fullName, mobile_number: phoneNumber, email: emailAddress }])
            .select('id, full_name, email, mobile_number')
            .single();

        if (error?.code === '23505') {
            const duplicateError = new Error('An account with this email address or phone number already exists. Please log in.');
            duplicateError.statusCode = 409;
            throw duplicateError;
        }

        if (error) throw new Error(error.message);
        return { user: guest, isStaff: false };
    }

    static async updateGuestProfile(guestId, profile) {
        const client = createServiceRoleSupabaseClient();
        const { data: currentGuest, error: currentGuestError } = await client
            .from('guests')
            .select('mobile_number')
            .eq('id', guestId)
            .maybeSingle();

        if (currentGuestError) throw new Error(currentGuestError.message);
        if (!currentGuest) {
            const notFoundError = new Error('User profile was not found.');
            notFoundError.statusCode = 404;
            throw notFoundError;
        }

        const { data: guest, error } = await client
            .from('guests')
            .update({
                full_name: profile.fullName,
                email: profile.email,
                mobile_number: profile.phone,
            })
            .eq('id', guestId)
            .select('id, full_name, email, mobile_number')
            .maybeSingle();

        if (error?.code === '23505') {
            const duplicateError = new Error('An account with this phone number already exists.');
            duplicateError.statusCode = 409;
            throw duplicateError;
        }

        if (error) throw new Error(error.message);
        if (!guest) {
            const notFoundError = new Error('User profile was not found.');
            notFoundError.statusCode = 404;
            throw notFoundError;
        }

        return { guest, previousMobileNumber: currentGuest.mobile_number };
    }
}