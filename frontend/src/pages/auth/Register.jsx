const handleRegister = async () => {
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
  })

  if (error) return alert(error.message)

  await supabase.from("profiles").insert([
    {
      id: data.user.id,
      name,
      role,
    },
  ])
}