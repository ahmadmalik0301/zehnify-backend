export type Tokens = {
    access_token: string;
    refresh_token: string;
};

export type AuthResponseFull = Tokens & {
    user: {
        id: string;
        email: string;
        firstName: string;
        lastName: string;
        role: string;
    };
};

export type AuthResponse = Omit<AuthResponseFull, 'refresh_token'>;
export type AuthResponseOmitRT = AuthResponse;
