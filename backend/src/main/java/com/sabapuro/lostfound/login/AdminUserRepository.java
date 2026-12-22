package com.sabapuro.lostfound.login;

import java.util.Optional;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class AdminUserRepository {
    private final JdbcClient jdbc;

    public AdminUserRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public Optional<AdminAccount> findAdminUserById(int adminId) {
        return jdbc.sql("SELECT id, pin FROM supervisors WHERE id = :id").param("id", adminId)
                .query((rs, row) -> new AdminAccount(rs.getInt("id"), rs.getString("pin"))).optional();
    }

    public record AdminAccount(int id, String pinHash) {
        @Override
        public String toString() {
            return "AdminAccount[credentials redacted]";
        }
    }
}
