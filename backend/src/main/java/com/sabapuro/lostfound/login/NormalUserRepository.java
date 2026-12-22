package com.sabapuro.lostfound.login;

import java.util.Optional;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class NormalUserRepository {
    private final JdbcClient jdbc;

    public NormalUserRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public Optional<StudentAccount> findNormalUserById(String studentId) {
        return jdbc.sql("SELECT id, name, pass FROM students WHERE id = :id").param("id", studentId)
                .query((rs, row) -> new StudentAccount(rs.getString("id"), rs.getString("name"), rs.getString("pass")))
                .optional();
    }

    public record StudentAccount(String studentId, String name, String passwordHash) {
        @Override
        public String toString() {
            return "StudentAccount[credentials redacted]";
        }
    }
}
