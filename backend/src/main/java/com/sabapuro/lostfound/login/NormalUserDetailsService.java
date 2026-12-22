package com.sabapuro.lostfound.login;

import java.util.List;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;

@Service
public class NormalUserDetailsService implements org.springframework.security.core.userdetails.UserDetailsService {
    private final NormalUserRepository repository;

    public NormalUserDetailsService(NormalUserRepository repository) {
        this.repository = repository;
    }

    @Override
    public UserDetails loadUserByUsername(String username) {
        var account = repository.findNormalUserById(username)
                .orElseThrow(() -> new UsernameNotFoundException("Student not found"));
        return new StudentPrincipal(account.studentId(), account.name(), account.passwordHash());
    }

    public static final class StudentPrincipal extends User {
        private static final long serialVersionUID = 1L;
        private final String name;

        public StudentPrincipal(String studentId, String name, String passwordHash) {
            super(studentId, passwordHash, List.of(new SimpleGrantedAuthority("ROLE_STUDENT")));
            this.name = name;
        }

        public String getName() {
            return name;
        }
    }
}
