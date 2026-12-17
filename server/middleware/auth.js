
const supabase = require("../supabase");

// Verifies the Bearer access token with Supabase and attaches the authenticated user to the request.
async function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({
      error: "Authentication required",
    });
  }

  const token = authHeader.split(" ")[1];

  try {
    const { data, error } = await supabase.auth.getUser(token);

    if (error || !data.user) {
      return res.status(401).json({
        error: "Invalid or expired access token",
      });
    }

    req.user = data.user;
    next();
  } catch (error) {
    console.error("Supabase token verification failed:", error.message);

    return res.status(503).json({
      error: "Authentication service temporarily unavailable",
    });
  }
}

module.exports = requireAuth;
