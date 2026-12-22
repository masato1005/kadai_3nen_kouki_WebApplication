package com.sabapuro.lostfound.login;

import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;

@Service
public class AdminUserDetailsService implements org.springframework.security.core.userdetails.UserDetailsService {
    private final AdminUserRepository repository;

    public AdminUserDetailsService(AdminUserRepository repository) {
        this.repository = repository;
    }

    @Override
    public UserDetails loadUserByUsername(String username) {
        final int id;
        try {
            id = Integer.parseInt(username);
        } catch (NumberFormatException exception) {
            throw new UsernameNotFoundException("Admin not found");
        }
        var account = repository.findAdminUserById(id)
                .orElseThrow(() -> new UsernameNotFoundException("Admin not found"));
        return User.withUsername(Integer.toString(account.id())).password(account.pinHash()).roles("ADMIN").build();
    }
}
