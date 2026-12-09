use std::time::Duration;

/// Expires sessions whose access token ran out more than a minute ago.
#[tokio::main]
async fn main() -> anyhow::Result<()> {
    let pool = sqlx::PgPool::connect(&std::env::var("DATABASE_URL")?).await?;
    let mut tick = tokio::time::interval(Duration::from_secs(60));
    loop {
        tick.tick().await;
        let gone = sqlx::query!("DELETE FROM sessions WHERE expires_at < now() - interval '1 minute'")
            .execute(&pool)
            .await?
            .rows_affected();
        if gone > 0 {
            tracing::info!(gone, "expired sessions");
        }
    }
}
